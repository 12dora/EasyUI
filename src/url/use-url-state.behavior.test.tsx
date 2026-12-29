// @vitest-environment happy-dom
/**
 * User risk: tabs and filters are controlled by this hook. If the local mirror
 * regresses, the control snaps back for the frame the router needs to catch up;
 * if two updates in one click handler do not compose, the second silently
 * overwrites the first; if `history: null` leaks into the address bar, a dialog
 * pollutes the host page's deep link.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { clearPendingSearch } from "./pending-search";
import { useUrlState } from "./use-url-state";
import { urlParam, type HistoryAdapter, type UrlStateSchema } from "./url-state";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface View {
  tab: "info" | "log";
  page: number;
  tags: readonly string[];
}

const SCHEMA: UrlStateSchema<View> = {
  tab: urlParam.enum(["info", "log"], "info"),
  page: urlParam.int(1, { min: 1 }),
  tags: urlParam.list(),
};

const PATHNAME = "/zh-CN/app/orders";

let view: MountedView | null = null;
let replaced: string[] = [];
let updates: unknown[] = [];
let hrefs: string[] = [];

beforeEach(() => {
  replaced = [];
  updates = [];
  hrefs = [];
  // 待落地查询串是模块级状态,用例之间不能互相看见
  clearPendingSearch();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function adapter(search: string): HistoryAdapter {
  // Hosts build this inline every render; the hook must not treat that as a change.
  return { pathname: PATHNAME, search, replace: (href) => replaced.push(href) };
}

function Harness({ search, local = false, prefix }: { search: string; local?: boolean; prefix?: string }) {
  const [state, update, controls] = useUrlState(SCHEMA, local ? null : adapter(search), { prefix });
  updates.push(update);
  hrefs.push(controls.hrefFor({ tab: "log", page: 2 }));
  return (
    <div>
      <span data-test-id="state">{JSON.stringify(state)}</span>
      <button type="button" data-test-id="log" onClick={() => update({ tab: "log" })} />
      <button
        type="button"
        data-test-id="compose"
        onClick={() => {
          update({ tab: "log" });
          update((prev) => ({ page: prev.page + 1 }));
          update((prev) => ({ page: prev.page + 1 }));
        }}
      />
      <button type="button" data-test-id="page0" onClick={() => update({ page: 0 })} />
      <button type="button" data-test-id="tags" onClick={() => update({ tags: ["a", "b"] })} />
      <button type="button" data-test-id="reset" onClick={() => controls.reset()} />
      <button type="button" data-test-id="reset-page" onClick={() => controls.reset(["page"])} />
    </div>
  );
}

/** Two widgets on one page, each with its own key prefix, sharing one address bar. */
function Pair({ search }: { search: string }) {
  const [a, updateA, controlsA] = useUrlState(SCHEMA, adapter(search), { prefix: "c." });
  const [b, updateB, controlsB] = useUrlState(SCHEMA, adapter(search), { prefix: "o." });
  return (
    <div>
      <span data-test-id="state">{JSON.stringify({ a, b })}</span>
      <button
        type="button"
        data-test-id="both"
        onClick={() => {
          updateA({ tab: "log" });
          updateB({ page: 2 });
        }}
      />
      <button
        type="button"
        data-test-id="reset-both"
        onClick={() => {
          controlsA.reset();
          controlsB.reset();
        }}
      />
    </div>
  );
}

async function renderPair(search: string) {
  if (view) await view.rerender(<Pair search={search} />);
  else view = await mount(<Pair search={search} />);
}

async function render(props: { search: string; local?: boolean; prefix?: string }) {
  if (view) await view.rerender(<Harness {...props} />);
  else view = await mount(<Harness {...props} />);
}

function click(testId: string) {
  act(() => {
    view!.host.querySelector<HTMLButtonElement>(`[data-test-id="${testId}"]`)!.click();
  });
}

function state(): View {
  return JSON.parse(view!.host.querySelector('[data-test-id="state"]')!.textContent ?? "{}") as View;
}

function pairState(): { a: View; b: View } {
  return JSON.parse(view!.host.querySelector('[data-test-id="state"]')!.textContent ?? "{}") as { a: View; b: View };
}

describe("useUrlState", () => {
  it("starts from the URL, with defaults filled in", async () => {
    await render({ search: "page=3&tags=x&tags=y" });
    expect(state()).toEqual({ tab: "info", page: 3, tags: ["x", "y"] });
  });

  it("mirrors a change in the same frame and writes it to the URL", async () => {
    await render({ search: "other=1" });
    click("log");
    expect(state().tab).toBe("log");
    expect(replaced.at(-1)).toBe(`${PATHNAME}?other=1&tab=log`);
  });

  it("catches up when the URL changes underneath (back / forward)", async () => {
    await render({ search: "tab=log" });
    expect(state().tab).toBe("log");
    await render({ search: "page=2" });
    expect(state()).toMatchObject({ tab: "info", page: 2 });
  });

  it("composes functional updates made in one act", async () => {
    await render({ search: "" });
    click("compose");
    expect(state()).toEqual({ tab: "log", page: 3, tags: [] });
    expect(replaced.at(-1)).toBe(`${PATHNAME}?tab=log&page=3`);
  });

  it("writes multi-values as repeated keys", async () => {
    await render({ search: "" });
    click("tags");
    expect(replaced.at(-1)).toBe(`${PATHNAME}?tags=a&tags=b`);
  });

  it("resets everything or only the chosen keys, keeping unowned params", async () => {
    await render({ search: "k=1&tab=log&page=4" });
    click("reset-page");
    expect(state()).toMatchObject({ tab: "log", page: 1 });
    expect(replaced.at(-1)).toBe(`${PATHNAME}?k=1&tab=log`);
    click("reset");
    expect(state()).toEqual({ tab: "info", page: 1, tags: [] });
    expect(replaced.at(-1)).toBe(`${PATHNAME}?k=1`);
  });

  it("drops the query string entirely once nothing is left", async () => {
    await render({ search: "tab=log" });
    click("reset");
    expect(replaced.at(-1)).toBe(PATHNAME);
  });

  it("hrefFor builds a link without changing state or the URL", async () => {
    await render({ search: "k=1&tags=x" });
    expect(hrefs.at(-1)).toBe(`${PATHNAME}?k=1&tags=x&tab=log&page=2`);
    expect(state().tab).toBe("info");
    expect(replaced).toEqual([]);
  });

  it("namespaces keys with a prefix", async () => {
    await render({ search: "tab=log&c.page=5", prefix: "c." });
    expect(state()).toMatchObject({ tab: "info", page: 5 });
    click("log");
    expect(replaced.at(-1)).toBe(`${PATHNAME}?tab=log&c.page=5&c.tab=log`);
  });

  it("keeps update identity stable although the adapter is rebuilt every render", async () => {
    await render({ search: "" });
    await render({ search: "" });
    expect(new Set(updates).size).toBe(1);
  });

  it("with a null history keeps state locally and never touches the URL", async () => {
    await render({ search: "tab=log", local: true });
    expect(state().tab).toBe("info");
    click("compose");
    expect(state()).toEqual({ tab: "log", page: 3, tags: [] });
    click("reset");
    expect(state()).toEqual({ tab: "info", page: 1, tags: [] });
    expect(replaced).toEqual([]);
    expect(hrefs.at(-1)).toBe("?tab=log&page=2");
  });

  it("normalises committed values the way the URL will read them back", async () => {
    await render({ search: "" });
    click("page0");
    // page: 0 cannot live in the URL (min 1); the control must not show 0 and then jump
    expect(state().page).toBe(1);
    expect(replaced.at(-1)).toBe(PATHNAME);
  });

  it("normalises in local mode too", async () => {
    await render({ search: "", local: true });
    click("page0");
    expect(state().page).toBe(1);
  });

  it("does not revert to an intermediate URL this hook wrote itself", async () => {
    await render({ search: "" });
    click("log");
    click("tags");
    expect(replaced).toEqual([`${PATHNAME}?tab=log`, `${PATHNAME}?tab=log&tags=a&tags=b`]);
    // the router lands the first write while the second is still in flight
    await render({ search: "tab=log" });
    expect(state()).toEqual({ tab: "log", page: 1, tags: ["a", "b"] });
    await render({ search: "tab=log&tags=a&tags=b" });
    expect(state()).toEqual({ tab: "log", page: 1, tags: ["a", "b"] });
    // a URL we never wrote (back button) still wins
    await render({ search: "page=2" });
    expect(state()).toEqual({ tab: "info", page: 2, tags: [] });
  });

  it("re-reads the URL when the prefix changes", async () => {
    await render({ search: "c.page=5&o.page=7", prefix: "c." });
    expect(state().page).toBe(5);
    await render({ search: "c.page=5&o.page=7", prefix: "o." });
    expect(state().page).toBe(7);
  });
});

describe("useUrlState with two prefixed instances", () => {
  it("composes writes made in the same act instead of overwriting each other", async () => {
    await renderPair("k=1");
    act(() => {
      view!.host.querySelector<HTMLButtonElement>('[data-test-id="both"]')!.click();
    });
    expect(replaced).toHaveLength(2);
    expect(replaced.at(-1)).toBe(`${PATHNAME}?k=1&c.tab=log&o.page=2`);
    expect(pairState().a.tab).toBe("log");
    expect(pairState().b.page).toBe(2);
  });

  it("resets both widgets in one handler", async () => {
    await renderPair("k=1&c.tab=log&o.page=3");
    act(() => {
      view!.host.querySelector<HTMLButtonElement>('[data-test-id="reset-both"]')!.click();
    });
    expect(replaced.at(-1)).toBe(`${PATHNAME}?k=1`);
  });

  it("builds on the landed URL once the router has caught up", async () => {
    await renderPair("");
    act(() => {
      view!.host.querySelector<HTMLButtonElement>('[data-test-id="both"]')!.click();
    });
    await renderPair("c.tab=log&o.page=2");
    act(() => {
      view!.host.querySelector<HTMLButtonElement>('[data-test-id="reset-both"]')!.click();
    });
    expect(replaced.at(-1)).toBe(PATHNAME);
  });
});

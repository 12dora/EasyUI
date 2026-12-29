// @vitest-environment happy-dom
/**
 * 用户风险:打开看到的是上次的旧记录、点一行没回填或浮层不关、翻页重复的检索刷屏、第一页失败无路可走、
 * 「加载更多」接错游标、键盘用户在行之间走不动、Esc 后焦点丢到 body。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { CursorPage } from "../data/use-cursor-list";
// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { collapseHistoryRepeats, formatHistoryTime, type SearchHistoryItem } from "./search-history-format";
import { SearchHistoryPopover, type SearchHistoryPopoverProps } from "./search-history-popover";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const q = (id: string) => document.querySelector<HTMLElement>(`[data-test-id="${id}"]`);
const rows = () => [...document.querySelectorAll<HTMLElement>(`[data-test-id="history-row"]`)];

const PAGE_1: SearchHistoryItem[] = [
  { id: "h1", summary: "TAC:热管散热器 AND 均热板", at: "2026-10-12T06:30:00Z" },
  { id: "h2", summary: "TAC:热管散热器 AND 均热板", at: "2026-10-12T06:29:00Z" },
  { id: "h3", summary: "申请人:示例企业 AND 分类:A01", at: "2026-10-11T02:00:00Z" },
];
const PAGE_2: SearchHistoryItem[] = [{ id: "h4", summary: "标题:散热片", at: "2026-10-10T02:00:00Z" }];

function pages(): SearchHistoryPopoverProps["load"] {
  return vi.fn(async (cursor: string | null): Promise<CursorPage<SearchHistoryItem>> => (cursor === null ? { items: PAGE_1, nextCursor: "p2" } : { items: PAGE_2, nextCursor: null }));
}

function props(overrides: Partial<SearchHistoryPopoverProps> = {}): SearchHistoryPopoverProps {
  return { load: pages(), onPick: vi.fn(), testId: "history", ...overrides };
}

async function open() {
  await click(q("history")!);
  await settle();
}

describe("SearchHistoryPopover 打开与回填", () => {
  it("the default trigger names the dialog; opening fetches the first page and focuses the panel", async () => {
    const load = pages();
    view = await mount(<SearchHistoryPopover {...props({ load })} />);
    const trigger = q("history")!;
    expect(trigger.textContent).toBe("检索记录");
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(load).not.toHaveBeenCalled();
    await open();
    expect(load).toHaveBeenCalledWith(null, expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const panel = q("history-panel")!;
    expect(panel.getAttribute("role")).toBe("dialog");
    expect(panel.getAttribute("aria-label")).toBe("检索记录");
    expect(document.activeElement).toBe(panel);
  });

  it("adjacent repeats collapse to the latest; each row is summary + time", async () => {
    view = await mount(<SearchHistoryPopover {...props()} />);
    await open();
    expect(rows().map((row) => row.title)).toEqual(["TAC:热管散热器 AND 均热板", "申请人:示例企业 AND 分类:A01"]);
    expect(rows()[0]!.getAttribute("aria-label")).toMatch(/^TAC:热管散热器 AND 均热板，.+/);
  });

  it("picking a row closes the popover first, then hands the item over", async () => {
    const onPick = vi.fn();
    view = await mount(<SearchHistoryPopover {...props({ onPick })} />);
    await open();
    await click(rows()[1]!);
    expect(onPick).toHaveBeenCalledWith(PAGE_1[2]);
    expect(q("history-panel")).toBeNull();
    expect(q("history")!.getAttribute("aria-expanded")).toBe("false");
  });

  it("Esc closes and gives focus back to the trigger", async () => {
    view = await mount(<SearchHistoryPopover {...props()} />);
    await open();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(q("history-panel")).toBeNull();
    expect(document.activeElement).toBe(q("history"));
  });

  it("↑ / ↓ / Home / End move focus between rows", async () => {
    view = await mount(<SearchHistoryPopover {...props()} />);
    await open();
    const key = (name: string) => act(async () => {
      document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
    });
    await key("ArrowDown");
    expect(document.activeElement).toBe(rows()[0]);
    await key("ArrowDown");
    expect(document.activeElement).toBe(rows()[1]);
    await key("ArrowDown");
    expect(document.activeElement).toBe(rows()[1]);
    await key("Home");
    expect(document.activeElement).toBe(rows()[0]);
    await key("End");
    expect(document.activeElement).toBe(rows()[1]);
  });
});

describe("SearchHistoryPopover 分页、空与失败", () => {
  it("加载更多 asks for the next cursor and appends", async () => {
    const load = pages();
    view = await mount(<SearchHistoryPopover {...props({ load })} />);
    await open();
    await click(q("history-load-more-button")!);
    await settle();
    expect(load).toHaveBeenLastCalledWith("p2", expect.anything());
    expect(rows().map((row) => row.title)).toContain("标题:散热片");
  });

  it("empty history says so", async () => {
    view = await mount(<SearchHistoryPopover {...props({ load: async () => ({ items: [], nextCursor: null }) })} />);
    await open();
    expect(q("history-empty")!.textContent).toBe("暂无检索记录");
  });

  it("a failed first page shows an inline retry that refetches without old rows", async () => {
    let fail = true;
    const load = vi.fn(async (): Promise<CursorPage<SearchHistoryItem>> => {
      if (fail) throw new Error("offline");
      return { items: PAGE_2, nextCursor: null };
    });
    view = await mount(<SearchHistoryPopover {...props({ load })} />);
    await open();
    expect(q("history-error")!.textContent).toContain("检索记录加载失败");
    expect(rows()).toHaveLength(0);
    fail = false;
    await click(q("history-retry")!);
    await settle();
    expect(q("history-error")).toBeNull();
    expect(rows().map((row) => row.title)).toEqual(["标题:散热片"]);
  });

  it("a render-function trigger receives the wiring", async () => {
    view = await mount(
      <SearchHistoryPopover
        {...props()}
        trigger={({ props: wiring, toggle, open: isOpen }) => (
          <button type="button" {...wiring} onClick={toggle} data-test-id="custom-trigger">
            {isOpen ? "关闭" : "记录"}
          </button>
        )}
      />,
    );
    await click(q("custom-trigger")!);
    await settle();
    expect(q("custom-trigger")!.textContent).toBe("关闭");
    expect(q("history-panel")).not.toBeNull();
    expect(q("custom-trigger")!.getAttribute("aria-controls")).toBe(q("history-panel")!.id);
  });

  it("labels and locale", async () => {
    view = await mount(<SearchHistoryPopover {...props({ locale: "en", labels: { empty: "Nothing yet" }, load: async () => ({ items: [], nextCursor: null }) })} />);
    expect(q("history")!.textContent).toBe("Search history");
    await open();
    expect(q("history-empty")!.textContent).toBe("Nothing yet");
  });
});

describe("SearchHistoryPopover 只在打开时取数", () => {
  it("fetches only while open: closing aborts the in-flight request and a stable commit never refetches", async () => {
    const signals: AbortSignal[] = [];
    const load = vi.fn((_cursor: string | null, context: { signal: AbortSignal }) => {
      signals.push(context.signal);
      return new Promise<CursorPage<SearchHistoryItem>>(() => undefined);
    });
    view = await mount(<SearchHistoryPopover {...props({ load })} />);
    await settle();
    expect(load).not.toHaveBeenCalled();
    await open();
    expect(load).toHaveBeenCalledTimes(1);
    await view.rerender(<SearchHistoryPopover {...props({ load })} />);
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    expect(signals[0]!.aborted).toBe(false);
    await click(q("history")!);
    expect(q("history-panel")).toBeNull();
    expect(signals[0]!.aborted).toBe(true);
  });

  it("reopening refetches the first page", async () => {
    const load = pages();
    view = await mount(<SearchHistoryPopover {...props({ load })} />);
    await open();
    await click(q("history")!);
    await open();
    expect(load).toHaveBeenCalledTimes(2);
    expect(load).toHaveBeenLastCalledWith(null, expect.anything());
  });
});

describe("SearchHistoryPopover resetKey(换账号 / 模块)", () => {
  let account = "alice";
  const byAccount = () => vi.fn(async (): Promise<CursorPage<SearchHistoryItem>> => ({ items: [{ id: `${account}-1`, summary: `${account} 的检索`, at: null }], nextCursor: null }));

  it("closed: switching does not fetch; on the next open alice's rows never show while bob's page is loading", async () => {
    account = "alice";
    const load = byAccount();
    view = await mount(<SearchHistoryPopover {...props({ load, resetKey: "alice" })} />);
    await open();
    expect(rows().map((row) => row.title)).toEqual(["alice 的检索"]);
    await click(q("history")!);
    expect(q("history-panel")).toBeNull();
    account = "bob";
    await view.rerender(<SearchHistoryPopover {...props({ load, resetKey: "bob" })} />);
    const calls = load.mock.calls.length;
    await settle();
    expect(load).toHaveBeenCalledTimes(calls);
    let release!: () => void;
    load.mockImplementationOnce(() => new Promise((resolve) => {
      release = () => resolve({ items: [{ id: "bob-1", summary: "bob 的检索", at: null }], nextCursor: null });
    }));
    await click(q("history")!);
    expect(rows()).toHaveLength(0);
    expect(q("history-loading")).not.toBeNull();
    await act(async () => release());
    await settle();
    expect(rows().map((row) => row.title)).toEqual(["bob 的检索"]);
  });

  it("open: switching clears alice's rows in the same commit and refetches the first page for bob", async () => {
    account = "alice";
    const load = byAccount();
    view = await mount(<SearchHistoryPopover {...props({ load, resetKey: "alice" })} />);
    await open();
    expect(rows().map((row) => row.title)).toEqual(["alice 的检索"]);
    account = "bob";
    const calls = load.mock.calls.length;
    await view.rerender(<SearchHistoryPopover {...props({ load, resetKey: "bob" })} />);
    expect(rows().map((row) => row.title)).not.toContain("alice 的检索");
    await settle();
    expect(load).toHaveBeenCalledTimes(calls + 1);
    expect(load).toHaveBeenLastCalledWith(null, expect.anything());
    expect(q("history-panel")).not.toBeNull();
    expect(rows().map((row) => row.title)).toEqual(["bob 的检索"]);
  });
});

describe("search-history-format", () => {
  const now = new Date("2026-10-31T06:00:00Z");

  it("today shows only the time, other days a date label, other years the year", () => {
    expect(formatHistoryTime("2026-10-31T06:30:00Z", "zh-CN", now)).toBe("14:30");
    expect(formatHistoryTime("2026-10-17T06:30:00Z", "zh-CN", now)).toBe("10月17日 14:30");
    expect(formatHistoryTime("2025-10-17T06:30:00Z", "zh-CN", now)).toBe("2025年10月17日 14:30");
    expect(formatHistoryTime("2026-10-17T06:30:00Z", "en", now)).toBe("Oct 17 14:30");
    expect(formatHistoryTime("not a date", "zh-CN", now)).toBe("");
    expect(formatHistoryTime(null, "zh-CN", now)).toBe("");
  });

  it("collapseHistoryRepeats keeps non-adjacent repeats and honours a custom key", () => {
    const items: SearchHistoryItem[] = [
      { id: "1", summary: "A", at: null },
      { id: "2", summary: "B", at: null },
      { id: "3", summary: "A", at: null },
    ];
    expect(collapseHistoryRepeats(items).map((item) => item.id)).toEqual(["1", "2", "3"]);
    expect(collapseHistoryRepeats(items, () => "same").map((item) => item.id)).toEqual(["1"]);
  });
});

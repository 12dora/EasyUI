// @vitest-environment happy-dom
/**
 * User risk: side-by-side panes stretch to each other's content height, or the page
 * scrolls sideways on phones; SplitPane must cap both panes to one viewport height.
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { SplitPane, splitPaneHeight } from "./split-pane";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.unstubAllGlobals();
});

/** 捕获每个 ResizeObserver 的回调与观察目标,按内容盒高度模拟某个滚动根的尺寸。 */
function stubResizeObserver() {
  const observers: Array<{ callback: ResizeObserverCallback; targets: Element[] }> = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      private readonly record: { callback: ResizeObserverCallback; targets: Element[] };
      constructor(cb: ResizeObserverCallback) {
        this.record = { callback: cb, targets: [] };
        observers.push(this.record);
      }
      observe(target: Element) {
        this.record.targets.push(target);
      }
      disconnect() {}
      unobserve() {}
    },
  );
  return async (target: Element, height: number) => {
    const entry = { target, contentRect: { width: 100, height } } as unknown as ResizeObserverEntry;
    await act(async () => {
      for (const o of observers) if (o.targets.includes(target)) o.callback([entry], {} as ResizeObserver);
    });
  };
}

async function render(node: Parameters<typeof mount>[0]) {
  view = await mount(node);
  return view.host as HTMLElement;
}

describe("SplitPane", () => {
  it("窗格间距随「行距」:md = --ui-gap-sm,lg = --ui-gap-lg,不写死 gap-4", async () => {
    const host = await render(
      <>
        <SplitPane side={<p>s</p>} main={<p>m</p>} testId="md" />
        <SplitPane side={<p>s</p>} main={<p>m</p>} gap="lg" testId="lg" />
      </>,
    );
    expect(byTestId(host, "md").className.split(/\s+/)).toContain("gap-[var(--ui-gap-sm,4px)]");
    const lg = byTestId(host, "lg").className.split(/\s+/);
    expect(lg).toContain("gap-[var(--ui-gap-lg,8px)]");
    expect(lg).not.toContain("gap-4");
  });

  it("sets the grid template with the side width first by default", async () => {
    const host = await render(<SplitPane side={<p>s</p>} main={<p>m</p>} testId="sp" />);
    const root = byTestId(host, "sp");
    expect(root.style.getPropertyValue("--easy-split-cols")).toBe("22rem minmax(0,1fr)");
    expect(root.className).toContain("ws-lg:grid-cols-[var(--easy-split-cols)]");
  });

  it("clamps height from the viewport minus chrome", async () => {
    const host = await render(<SplitPane side="s" main="m" testId="sp" />);
    const root = byTestId(host, "sp");
    expect(root.style.getPropertyValue("--easy-split-h")).toBe(
      "clamp(32rem, calc(100dvh - var(--easy-shell-chrome, 12rem)), 52rem)",
    );
    expect(splitPaneHeight("10rem", "20rem", "40rem")).toBe("clamp(20rem, calc(100dvh - 10rem), 40rem)");
    expect(root.className).toContain("ws-lg:h-[var(--easy-split-h)]");
  });

  it("height=auto applies no clamp", async () => {
    const host = await render(<SplitPane side="s" main="m" height="auto" testId="sp" />);
    const root = byTestId(host, "sp");
    expect(root.style.getPropertyValue("--easy-split-h")).toBe("");
    expect(root.className).not.toContain("h-[var(--easy-split-h)]");
  });

  it("panes are min-h-0 overflow-hidden flex columns", async () => {
    const host = await render(<SplitPane side="s" main="m" testId="sp" />);
    for (const part of ["split-pane-side", "split-pane-main"]) {
      const pane = host.querySelector(`[data-part='${part}']`) as HTMLElement;
      const classes = pane.className.split(/\s+/);
      expect(classes).toEqual(expect.arrayContaining(["min-h-0", "overflow-hidden", "flex", "flex-col"]));
    }
  });

  it("stacks as one column below the breakpoint", async () => {
    const host = await render(<SplitPane side="s" main="m" stackBelow="ws-md" testId="sp" />);
    const classes = byTestId(host, "sp").className.split(/\s+/);
    expect(classes).toContain("grid-cols-1");
    expect(classes).toContain("ws-md:grid-cols-[var(--easy-split-cols)]");
    expect(classes).toContain("ws-md:h-[var(--easy-split-h)]");
    expect(classes.some((c) => c.startsWith("ws-lg:"))).toBe(false);
  });

  it("sidePosition=right puts main first and the side column last", async () => {
    const host = await render(<SplitPane side="s" main="m" sidePosition="right" sideWidth="18rem" testId="sp" />);
    const root = byTestId(host, "sp");
    expect(root.style.getPropertyValue("--easy-split-cols")).toBe("minmax(0,1fr) 18rem");
    const parts = Array.from(root.children).map((c) => (c as HTMLElement).dataset.part);
    expect(parts).toEqual(["split-pane-main", "split-pane-side"]);
  });

  it("mode=document: sticky capped side, page-flow main, no viewport clamp", async () => {
    const host = await render(<SplitPane mode="document" side="s" main="m" height="viewport" testId="sp" />);
    const root = byTestId(host, "sp");
    expect(root.dataset.mode).toBe("document");
    expect(root.style.getPropertyValue("--easy-split-h")).toBe("");
    expect(root.style.getPropertyValue("--easy-split-top")).toBe("0px");
    const side = host.querySelector("[data-part='split-pane-side']") as HTMLElement;
    const sideClasses = side.className.split(/\s+/);
    expect(sideClasses).toEqual(expect.arrayContaining(["min-w-0", "ws-lg:sticky", "ws-lg:overflow-y-auto", "ws-lg:overscroll-contain"]));
    expect(side.className).toContain("ws-lg:max-h-[calc(var(--easy-split-band,100dvh)-var(--easy-split-top)-16px)]");
    const main = host.querySelector("[data-part='split-pane-main']") as HTMLElement;
    expect(main.className).not.toContain("overflow");
  });

  it("mode=document writes the main band onto the side column", async () => {
    const host = await render(
      <main style={{ height: "600px" }}>
        <SplitPane mode="document" side="s" main="m" sideStickyTop="var(--nav-top, 0px)" stackBelow="ws-md" testId="sp" />
      </main>,
    );
    const root = byTestId(host, "sp");
    expect(root.style.getPropertyValue("--easy-split-top")).toBe("var(--nav-top, 0px)");
    expect(root.className).toContain("ws-md:grid-cols-[var(--easy-split-cols)]");
    const side = host.querySelector("[data-part='split-pane-side']") as HTMLElement;
    expect(side.style.getPropertyValue("--easy-split-band")).toMatch(/^\d+(\.\d+)?px$/);
  });

  it("mode=document 封顶带取滚动根内容盒(与 sticky top 0 的起算边一致),侧栏不被下内边距裁掉", async () => {
    const resize = stubResizeObserver();
    const padded = { paddingTop: "40px", paddingBottom: "40px", overflowY: "auto" } as const;
    const host = await render(
      <>
        <main data-root="content" style={padded}>
          <SplitPane mode="document" side="s" main="m" testId="c" />
        </main>
      </>,
    );
    await resize(host.querySelector("[data-root='content']") as HTMLElement, 320);
    const bandOf = (id: string) =>
      (byTestId(host, id).querySelector("[data-part='split-pane-side']") as HTMLElement).style.getPropertyValue("--easy-split-band");
    expect(bandOf("c")).toBe("320px");
    expect(byTestId(host, "c").style.getPropertyValue("--easy-split-top")).toBe("0px");
  });

  it("mode=document numeric sideStickyTop is px", async () => {
    const host = await render(<SplitPane mode="document" side="s" main="m" sideStickyTop={48} testId="sp" />);
    expect(byTestId(host, "sp").style.getPropertyValue("--easy-split-top")).toBe("48px");
  });

  it("default mode is panes", async () => {
    const host = await render(<SplitPane side="s" main="m" testId="sp" />);
    expect(byTestId(host, "sp").dataset.mode).toBe("panes");
  });
});

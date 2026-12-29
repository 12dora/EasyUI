// @vitest-environment happy-dom
/**
 * 用户风险:「+N」触发器的宽度随数字不单调(比例数字的字体里「+11」比「+10」窄)时,页签条在两个收起数之间来回,
 * layout effect 里无限 setState,整页报 React #185(macOS Chrome 拖动窗口宽度时出现过)。
 */
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { nextTriggerReserve } from "./tab-overflow";
import { TabList, type TabDefinition } from "./tabs";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// 菜单本体与本用例无关:换成只画「+N」的按钮(也不让本文件预热真实菜单模块的转换缓存,别的用例要看到加载前的占位)。
vi.mock("./tab-overflow-menu", () => ({ TabOverflowMenuButton: ({ short }: { short: string }) => <button type="button">{short}</button> }));

const TAB_WIDTH = 80;
const FRAME_WIDTH = 300;
/** 「+3」比「+2」窄:预留 62 → 条上留 2 个(收 3),预留 60 → 留 3 个(收 2);按当次宽度预留会互相推翻。 */
const TRIGGER_WIDTH: Record<string, number> = { "+2": 62, "+3": 60 };
const NAMES = ["offsetWidth", "clientWidth"] as const;
const originals = new Map(NAMES.map((name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)]));
const originalObserver = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");

let view: MountedView | null = null;

function widthOf(node: HTMLElement): number {
  if (node.getAttribute("role") === "tab") return TAB_WIDTH;
  if (node.getAttribute("data-part") !== "tab-overflow") return 0;
  const text = node.textContent ?? "";
  return Object.entries(TRIGGER_WIDTH).find(([label]) => text.includes(label))?.[1] ?? 0;
}

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  observed: Element[] = [];
  constructor(private readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.instances.push(this);
  }
  observe(target: Element) {
    this.observed.push(target);
  }
  unobserve() {}
  disconnect() {
    this.observed = [];
  }
  fire(target: Element, width: number) {
    this.callback([{ target, contentRect: { width, height: 0 } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver);
  }
}

const TABS: readonly TabDefinition[] = ["a", "b", "c", "d", "e"].map((key) => ({ key, label: `Tab ${key}` }));

function Strip() {
  const [active, setActive] = useState("a");
  return <TabList idBase="x" aria-label="Sections" tabs={TABS} activeKey={active} onSelect={setActive} overflow="menu" />;
}

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get(this: HTMLElement) { return widthOf(this); } });
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get(this: HTMLElement) { return this.getAttribute("data-part") === "tab-list-frame" ? FRAME_WIDTH : 0; } });
  FakeResizeObserver.instances = [];
  Object.defineProperty(globalThis, "ResizeObserver", { configurable: true, writable: true, value: FakeResizeObserver });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  for (const [name, descriptor] of originals) {
    if (descriptor) Object.defineProperty(HTMLElement.prototype, name, descriptor);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
  }
  if (originalObserver) Object.defineProperty(globalThis, "ResizeObserver", originalObserver);
});

describe("TabList overflow=menu · 触发器预留宽度", () => {
  it("预留宽度只增不减,不低于下限", () => {
    expect(nextTriggerReserve(56, 0)).toBe(56);
    expect(nextTriggerReserve(56, 62)).toBe(62);
    expect(nextTriggerReserve(62, 60)).toBe(62);
  });

  it("触发器宽度随数字不单调时不来回,收起数稳定", async () => {
    view = await mount(<Strip />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const frame = view.host.querySelector<HTMLElement>('[data-part="tab-list-frame"]')!;
    const resize = async () => {
      const observer = FakeResizeObserver.instances.find((instance) => instance.observed.includes(frame));
      await act(async () => observer?.fire(frame, FRAME_WIDTH));
    };
    const shown = () => view!.host.querySelectorAll('[role="tab"]').length;
    await resize();
    const first = shown();
    await resize();
    expect(shown()).toBe(first);
    expect(first).toBe(2);
  });
});

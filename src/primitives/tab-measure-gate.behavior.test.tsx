// @vitest-environment happy-dom
/**
 * 用户风险:页签条为了性能不再每次提交都量布局后,指示条在真正改变几何的时刻停在旧位置 ——
 * 标签里后到的计数(含 JSX 标签)、侧栏收起 / 工作区缩放、网页字体就绪、尺寸档变化;
 * 反过来,父级与页签无关的重渲染(筛选框每次按键)仍然每次都读 offset*,拖慢输入。
 */
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { TabList, type TabDefinition, type TabListProps } from "./tabs";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DESCRIPTORS = ["offsetLeft", "offsetTop", "offsetWidth", "offsetHeight", "clientWidth"] as const;
const originals = new Map(DESCRIPTORS.map((name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)]));
const originalObserver = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");

let view: MountedView | null = null;
/** 页签上 offset* 被读了几次(= 测量次数的代理)。 */
let reads = 0;
/** 每个字符的宽度(模拟网页字体就绪前后宽度不同)。 */
let charWidth = 10;
/** 按页签 testId 追加的宽度(模拟图标加载:宽度变、文字不变)。 */
const extras = new Map<string, number>();
/** `overflow="menu"` 外框的内容宽度。 */
let frameWidth = 0;

function isTab(node: HTMLElement): boolean {
  return node.getAttribute("role") === "tab";
}

/** happy-dom 不排版:页签宽 = 文字长度 × charWidth(sm 档再减 2px / 字)+ extras,左偏移 = 前面页签宽度与列间距之和。 */
function widthOf(node: Element): number {
  const small = node.parentElement?.getAttribute("data-size") === "sm";
  return (node.textContent ?? "").length * (small ? charWidth - 2 : charWidth) + (extras.get(node.getAttribute("data-test-id") ?? "") ?? 0);
}

function gapOf(node: HTMLElement): number {
  return Number.parseFloat(node.parentElement?.style.columnGap ?? "") || 0;
}

function define(name: (typeof DESCRIPTORS)[number], get: (node: HTMLElement) => number) {
  Object.defineProperty(HTMLElement.prototype, name, {
    configurable: true,
    get(this: HTMLElement) {
      if (isTab(this)) reads += 1;
      return get(this);
    },
  });
}

function installLayout() {
  define("offsetWidth", (node) => (isTab(node) ? widthOf(node) : 0));
  define("offsetHeight", (node) => (isTab(node) ? 36 : 0));
  define("offsetTop", () => 0);
  define("offsetLeft", (node) => {
    if (!isTab(node) || !node.parentElement) return 0;
    const tabs = Array.from(node.parentElement.querySelectorAll('[role="tab"]'));
    const index = tabs.indexOf(node);
    return tabs.slice(0, index).reduce((sum, tab) => sum + widthOf(tab), 0) + index * gapOf(node);
  });
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute("data-part") === "tab-list-frame" ? frameWidth : 0;
    },
  });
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
  fire(entries: ResizeObserverEntry[] = []) {
    this.callback(entries, this as unknown as ResizeObserver);
  }
}

const TABS: readonly TabDefinition[] = [
  { key: "a", label: "Alpha", testId: "tab-a" },
  { key: "b", label: "Beta", testId: "tab-b" },
  { key: "c", label: "Gamma", testId: "tab-c" },
];

/** 父级:`tick` 与页签无关(模拟筛选框按键引起的重渲染)。 */
function Host({ tick, tabs = TABS, ...props }: { tick: number; tabs?: readonly TabDefinition[] } & Partial<TabListProps>) {
  const [active, setActive] = useState("b");
  return (
    <div data-tick={tick}>
      <TabList idBase="g" aria-label="Sections" tabs={tabs} activeKey={active} onSelect={setActive} testId="strip" {...props} />
    </div>
  );
}

function indicator(): HTMLElement {
  return byTestId(view!.host, "strip-indicator");
}

function place(x: number, w: number): string {
  return `translateX(${x}px) scaleX(${w})`;
}

function boxEntry(target: Element, width: number): ResizeObserverEntry {
  return { target, borderBoxSize: [{ inlineSize: width, blockSize: 36 }], contentRect: { width, height: 36 } } as unknown as ResizeObserverEntry;
}

/** 一批尺寸变化:通知每个观察着这些元素的观察器(各自只收到自己观察的条目)。 */
async function resizeBatch(changes: readonly (readonly [Element, number])[]) {
  await act(async () => {
    for (const observer of FakeResizeObserver.instances) {
      const entries = changes.filter(([target]) => observer.observed.includes(target)).map(([target, width]) => boxEntry(target, width));
      if (entries.length > 0) observer.fire(entries);
    }
  });
}

async function resize(target: Element, width: number) {
  await resizeBatch([[target, width]]);
}

beforeEach(() => {
  installLayout();
  installReducedMotion(false);
  reads = 0;
  charWidth = 10;
  frameWidth = 0;
  extras.clear();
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
  if (originalMatchMedia) Object.defineProperty(window, "matchMedia", originalMatchMedia);
});

describe("TabList · 只在几何可能变化时测量", () => {
  it("父级无关的重渲染不读页签布局(scroll 与 menu 两种条)", async () => {
    for (const overflow of ["scroll", "menu"] as const) {
      view = await mount(<Host tick={0} overflow={overflow} />);
      expect(reads).toBeGreaterThan(0);
      expect(indicator().style.transform).toBe(place(50, 40));
      reads = 0;
      await view.rerender(<Host tick={1} overflow={overflow} />);
      await view.rerender(<Host tick={2} overflow={overflow} tabs={TABS.map((tab) => ({ ...tab }))} />);
      expect(reads).toBe(0);
      await view.unmount();
      view = null;
    }
  });

  it("选中项变化照常重量并滑动", async () => {
    view = await mount(<Host tick={0} />);
    await click(byTestId(view.host, "tab-c"));
    expect(indicator().style.transform).toBe(place(90, 50));
  });

  it("JSX 标签里后到的计数:数据签名看不到,文字变化也会重量", async () => {
    const withCount = (count: ReactNode) => TABS.map((tab) => (tab.key === "a" ? { ...tab, label: <span>Alpha{count}</span> } : tab));
    view = await mount(<Host tick={0} tabs={withCount(null)} />);
    expect(indicator().style.transform).toBe(place(50, 40));
    await view.rerender(<Host tick={0} tabs={withCount(<b>12</b>)} />);
    expect(indicator().style.transform).toBe(place(70, 40));
  });

  it("尺寸档变化(类名变、文字不变)也重量", async () => {
    view = await mount(<Host tick={0} size="md" />);
    expect(indicator().style.transform).toBe(place(50, 40));
    await view.rerender(<Host tick={0} size="sm" />);
    expect(indicator().style.transform).toBe(place(40, 32));
  });

  it("条或页签尺寸变化(侧栏收起、工作区缩放、页签自己变宽)经尺寸观察重量", async () => {
    view = await mount(<Host tick={0} />);
    const first = byTestId(view.host, "tab-a");
    // 不经 TabList 重渲染,页签内部自己变宽:只有尺寸观察看得到。
    charWidth = 12;
    await resize(first, 60);
    expect(indicator().style.transform).toBe(place(60, 48));
    charWidth = 10;
    await resize(byTestId(view.host, "strip"), 400);
    expect(indicator().style.transform).toBe(place(50, 40));
  });

  it("同一批里前一个页签变宽、后一个等量变窄(总宽不变):逐个比较,指示条照样重量", async () => {
    view = await mount(<Host tick={0} />);
    const [a, , c] = ["tab-a", "tab-b", "tab-c"].map((id) => byTestId(view!.host, id));
    await resizeBatch([[a!, 50], [c!, 50]]);
    extras.set("tab-a", 20);
    extras.set("tab-c", -20);
    await resizeBatch([[a!, 70], [c!, 30]]);
    expect(indicator().style.transform).toBe(place(70, 40));
  });

  it("只改条的内联列间距(没有盒子变大小)也重量", async () => {
    view = await mount(<Host tick={0} />);
    expect(indicator().style.transform).toBe(place(50, 40));
    await view.rerender(<Host tick={0} style={{ columnGap: 8 }} />);
    expect(indicator().style.transform).toBe(place(58, 40));
  });

  it("menu:条上页签自己变宽(图标加载,文字与外框都不变)时重算收起,放不下的进「+N」", async () => {
    frameWidth = 150;
    view = await mount(<Host tick={0} overflow="menu" />);
    expect(view.host.querySelectorAll('[role="tab"]')).toHaveLength(3);
    const a = byTestId(view.host, "tab-a");
    extras.set("tab-a", 30);
    await resize(a, 80);
    expect(view.host.querySelectorAll('[role="tab"]').length).toBeLessThan(3);
    expect(view.host.querySelector("[data-part='tab-overflow']")).not.toBeNull();
  });

  it("网页字体就绪后重量", async () => {
    let ready: () => void = () => {};
    const fonts = { ready: new Promise<void>((resolve) => (ready = resolve)) };
    Object.defineProperty(document, "fonts", { configurable: true, value: fonts });
    try {
      view = await mount(<Host tick={0} />);
      expect(indicator().style.transform).toBe(place(50, 40));
      charWidth = 8;
      await act(async () => ready());
      expect(indicator().style.transform).toBe(place(40, 32));
    } finally {
      delete (document as unknown as Record<string, unknown>).fonts;
    }
  });
});

const LINKS: readonly TabDefinition[] = TABS.map((tab) => ({ ...tab, href: `/x/${tab.key}` }));

function LinkHost({ tick, active }: { tick: number; active: string }) {
  return (
    <div data-tick={tick}>
      <TabList idBase="l" aria-label="Sections" tabs={LINKS} activeKey={active} onSelect={() => undefined} testId="strip" />
    </div>
  );
}

describe("TabList · 链接页签属性", () => {
  it("只写与现值不同的属性;无关重渲染不写 DOM", async () => {
    view = await mount(<LinkHost tick={0} active="b" />);
    const anchor = byTestId(view.host, "tab-a");
    expect(anchor.getAttribute("aria-selected")).toBe("false");
    const writes: string[] = [];
    const original = anchor.setAttribute.bind(anchor);
    anchor.setAttribute = (name: string, value: string) => {
      writes.push(name);
      original(name, value);
    };
    await view.rerender(<LinkHost tick={1} active="b" />);
    expect(writes).toEqual([]);
    await view.rerender(<LinkHost tick={1} active="a" />);
    expect(anchor.getAttribute("aria-selected")).toBe("true");
    expect(anchor.getAttribute("tabindex")).toBe("0");
    expect(writes).toEqual(expect.arrayContaining(["aria-selected", "tabindex", "aria-controls"]));
    expect(writes).not.toContain("id");
  });
});

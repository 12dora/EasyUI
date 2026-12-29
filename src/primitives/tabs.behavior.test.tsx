// @vitest-environment happy-dom
/**
 * 用户风险:页签条换了默认样式之后,活动页签底下的下划线要么停错位置、要么换页签时不跟着走;
 * 自己定样式的宿主(`variant="plain"` 或传了 `tab.className`)被强加默认类、或传了 className 就被悄悄改成别的变体;
 * 触屏上页签命中区不足 44px;
 * 或者键盘 / ARIA 契约在改样式时被顺手改坏。减少动态效果时滑块不能带过渡。
 */
import { act, createRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { TabList, tabPanelId, tabTriggerId, type TabDefinition, type TabListVariant } from "./tabs";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TAB_WIDTH = 80;
const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
const originalLeft = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetLeft");
const originalWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth");
const originalTop = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetTop");
const originalObserver = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
const originalRaf = Object.getOwnPropertyDescriptor(window, "requestAnimationFrame");
const originalCaf = Object.getOwnPropertyDescriptor(window, "cancelAnimationFrame");

/** 手动推进的动画帧:断言「首帧不带过渡」时帧还没跑,不靠 happy-dom 的计时。 */
let frames = new Map<number, FrameRequestCallback>();
let nextFrame = 1;

function installManualFrames() {
  frames = new Map();
  nextFrame = 1;
  Object.defineProperty(window, "requestAnimationFrame", {
    configurable: true,
    writable: true,
    value: (callback: FrameRequestCallback) => {
      const id = nextFrame++;
      frames.set(id, callback);
      return id;
    },
  });
  Object.defineProperty(window, "cancelAnimationFrame", {
    configurable: true,
    writable: true,
    value: (id: number) => frames.delete(id),
  });
}

async function flushFrames() {
  await act(async () => {
    const pending = Array.from(frames.values());
    frames.clear();
    for (const callback of pending) callback(0);
  });
}

let view: MountedView | null = null;

function restore(target: object, name: string, descriptor: PropertyDescriptor | undefined) {
  if (descriptor) Object.defineProperty(target, name, descriptor);
  else delete (target as Record<string, unknown>)[name];
}

/**
 * happy-dom 不排版:每个页签宽 `TAB_WIDTH` 加上 `data-extra`(模拟标签里后到的计数药丸),
 * 左偏移是前面页签宽度之和,`data-top` 模拟折行。
 */
function tabWidth(node: Element): number {
  return TAB_WIDTH + Number(node.getAttribute("data-extra") ?? 0);
}

function installTabLayout() {
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute("role") === "tab" ? tabWidth(this) : 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "offsetLeft", {
    configurable: true,
    get(this: HTMLElement) {
      if (this.getAttribute("role") !== "tab" || !this.parentElement) return 0;
      const tabs = Array.from(this.parentElement.querySelectorAll('[role="tab"]'));
      return tabs.slice(0, tabs.indexOf(this)).reduce((sum, node) => sum + tabWidth(node), 0);
    },
  });
  Object.defineProperty(HTMLElement.prototype, "offsetTop", {
    configurable: true,
    get(this: HTMLElement) {
      return Number(this.getAttribute("data-top") ?? 0);
    },
  });
}

/** 记下被观察的元素、可手动触发的 ResizeObserver 替身。 */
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
  { key: "overview", label: "Overview", dataAttributes: { "data-test-id": "tab-overview" } },
  { key: "orders", label: "Orders", dataAttributes: { "data-test-id": "tab-orders" } },
  { key: "invoices", label: "Invoices", dataAttributes: { "data-test-id": "tab-invoices" } },
];

function Strip({ variant, tabs = TABS, className }: { variant?: TabListVariant; tabs?: readonly TabDefinition[]; className?: string }) {
  const [active, setActive] = useState("overview");
  return (
    <TabList idBase="t" aria-label="Sections" tabs={tabs} activeKey={active} onSelect={setActive} variant={variant} className={className} testId="strip" />
  );
}

/** 下划线的 transform:左移 x、横向缩放到宽度 w。 */
function place(x: number, w: number): string {
  return `translateX(${x}px) scaleX(${w})`;
}

function indicator(): HTMLElement {
  return byTestId(view!.host, "strip-indicator");
}

function tab(key: string): HTMLElement {
  return byTestId(view!.host, `tab-${key}`);
}

beforeEach(() => {
  installTabLayout();
  installReducedMotion(false);
  installManualFrames();
  FakeResizeObserver.instances = [];
  Object.defineProperty(globalThis, "ResizeObserver", { configurable: true, writable: true, value: FakeResizeObserver });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  restore(window, "matchMedia", originalMatchMedia);
  restore(HTMLElement.prototype, "offsetLeft", originalLeft);
  restore(HTMLElement.prototype, "offsetWidth", originalWidth);
  restore(HTMLElement.prototype, "offsetTop", originalTop);
  restore(globalThis, "ResizeObserver", originalObserver);
  restore(window, "requestAnimationFrame", originalRaf);
  restore(window, "cancelAnimationFrame", originalCaf);
});

describe("TabList · underline (default)", () => {
  it("skins the strip and the tabs, merging the host className", async () => {
    view = await mount(<Strip className="mt-5" />);
    const list = byTestId(view.host, "strip");
    for (const token of ["relative", "flex", "overflow-x-auto", "scrollbar-hide", "border-b", "border-hairline", "mt-5"]) {
      expect(list.className.split(/\s+/)).toContain(token);
    }
    expect(tab("overview").className).toContain("text-ink font-medium");
    expect(tab("overview").className).toContain("px-3 pb-2.5 pt-2 text-body");
    expect(tab("orders").className).toContain("text-ink-soft");
    expect(tab("orders").className).not.toContain("font-medium");
    // overflow-x-auto 会裁掉外扩的 focus ring:默认页签用内缩的。
    expect(tab("orders").className).toContain("focus-visible:outline-offset-[-2px]");
  });

  it("re-measures when a label grows under the same keys", async () => {
    view = await mount(<Strip />);
    await click(tab("orders"));
    expect(indicator().style.transform).toBe(place(TAB_WIDTH, TAB_WIDTH));
    // 计数药丸后到:同一组 key,前一个页签变宽 28px,活动页签跟着右移。
    const grown = TABS.map((item) => (item.key === "overview" ? { ...item, label: "Overview 12", dataAttributes: { ...item.dataAttributes, "data-extra": "28" } } : item));
    await view.rerender(<Strip tabs={grown} />);
    expect(indicator().style.transform).toBe(place(TAB_WIDTH + 28, TAB_WIDTH));
  });

  it("observes the strip and every tab so async label growth anywhere moves the indicator", async () => {
    view = await mount(<Strip />);
    const observing = (node: Element) => FakeResizeObserver.instances.find((instance) => instance.observed.includes(node));
    expect(observing(byTestId(view.host, "strip"))).toBeDefined();
    const observer = observing(tab("overview"));
    expect(observer).toBeDefined();
    // 标签内部自己长宽(不经 TabList 重渲染),只有尺寸观察能看到。
    tab("overview").setAttribute("data-extra", "40");
    const entry = { target: tab("overview"), borderBoxSize: [{ inlineSize: TAB_WIDTH + 40, blockSize: 36 }], contentRect: { width: TAB_WIDTH + 40, height: 36 } };
    await act(async () => observer?.fire([entry as unknown as ResizeObserverEntry]));
    expect(indicator().style.transform).toBe(place(0, TAB_WIDTH + 40));
    // 选中项之前的页签自己变宽(不经 TabList 重渲染):条宽不变,选中页签被推右,指示条跟着重量。
    await click(tab("orders"));
    expect(observing(tab("orders"))).toBe(observer);
    tab("overview").setAttribute("data-extra", "60");
    const before = { target: tab("overview"), borderBoxSize: [{ inlineSize: TAB_WIDTH + 60, blockSize: 36 }], contentRect: { width: TAB_WIDTH + 60, height: 36 } };
    await act(async () => observer?.fire([before as unknown as ResizeObserverEntry]));
    expect(indicator().style.transform).toBe(place(TAB_WIDTH + 60, TAB_WIDTH));
  });

  it("hides the indicator when the strip wraps", async () => {
    const wrapped = TABS.map((item) => (item.key === "invoices" ? { ...item, dataAttributes: { ...item.dataAttributes, "data-top": "32" } } : item));
    view = await mount(<Strip tabs={wrapped} />);
    expect(indicator().style.opacity).toBe("0");
  });

  it("keeps the skin and indicator for an explicit underline even when tabs pass className", async () => {
    const custom = TABS.map((item) => ({ ...item, className: "host-tab" }));
    view = await mount(<Strip tabs={custom} variant="underline" />);
    expect(byTestId(view.host, "strip").className).toContain("border-hairline");
    expect(view.host.querySelectorAll("[data-tab-indicator]")).toHaveLength(1);
    expect(tab("overview").className.split(/\s+/)).toContain("host-tab");
    expect(tab("overview").className).not.toContain("text-body");
  });

  it("stays underline when only some tabs pass className", async () => {
    const mixed = TABS.map((item, index) => (index === 0 ? { ...item, className: "host-tab" } : item));
    view = await mount(<Strip tabs={mixed} />);
    expect(view.host.querySelectorAll("[data-tab-indicator]")).toHaveLength(1);
    expect(tab("overview").className.split(/\s+/)).toContain("host-tab");
    expect(tab("orders").className).toContain("text-ink-soft");
  });

  it("places one indicator under the selected tab and slides it on selection", async () => {
    view = await mount(<Strip />);
    expect(view.host.querySelectorAll("[data-tab-indicator]")).toHaveLength(1);
    expect(indicator().getAttribute("aria-hidden")).toBe("true");
    expect(indicator().className).toContain("bg-action");
    expect(indicator().className).toContain("h-0.5");
    // 只动 transform:1px 宽的条按 scaleX 伸到页签宽度,不改 width(不触发布局)。
    expect(indicator().style.transform).toBe(place(0, TAB_WIDTH));
    expect(indicator().style.width).toBe("");
    expect(indicator().className).toContain("origin-left");
    expect(indicator().style.opacity).toBe("1");
    // 首帧落位不带过渡:进场不是状态变化。
    expect(indicator().className).not.toContain("transition-");

    await flushFrames();
    expect(indicator().className).toContain("transition-transform");
    expect(indicator().className).toContain("duration-[var(--duration-base)]");
    expect(indicator().className).toContain("ease-[var(--ease-out-paper)]");

    await click(tab("invoices"));
    expect(tab("invoices").getAttribute("aria-selected")).toBe("true");
    expect(indicator().style.transform).toBe(place(TAB_WIDTH * 2, TAB_WIDTH));
    expect(tab("invoices").className).toContain("font-medium");
    expect(tab("overview").className).not.toContain("font-medium");
  });

  it("keeps the indicator hidden when the active key is not on the strip", async () => {
    view = await mount(<TabList idBase="t" aria-label="Sections" tabs={TABS} activeKey="gone" onSelect={() => {}} testId="strip" />);
    expect(indicator().style.opacity).toBe("0");
  });

  it("drops the transition under reduced motion", async () => {
    installReducedMotion(true);
    view = await mount(<Strip />);
    await flushFrames();
    await click(tab("orders"));
    expect(indicator().style.transform).toBe(place(TAB_WIDTH, TAB_WIDTH));
    expect(indicator().className).not.toContain("transition-");
  });

});

describe("TabList · variant is explicit", () => {
  it("stays underline when every tab passes className (no plain inference)", async () => {
    const custom = TABS.map((item) => ({ ...item, className: "host-tab" }));
    view = await mount(<Strip tabs={custom} className="host-strip" />);
    const list = byTestId(view.host, "strip");
    expect(list.getAttribute("data-variant")).toBe("underline");
    for (const token of ["border-b", "border-hairline", "overflow-x-auto", "host-strip"]) expect(list.className.split(/\s+/)).toContain(token);
    expect(view.host.querySelectorAll("[data-tab-indicator]")).toHaveLength(1);
    expect(tab("overview").className.split(/\s+/)).toContain("host-tab");
  });
});

describe("TabList · touch target", () => {
  it("every tab carries easy-hit; scroll strips also grow tabs to 44px under coarse pointers", async () => {
    view = await mount(<Strip />);
    const tokens = tab("overview").className.split(/\s+/);
    expect(tokens).toContain("easy-hit");
    // overflow-x-auto 会裁掉纵向外扩的 ::after:页签自身补到 44px 高。
    expect(tokens).toContain("[@media(pointer:coarse)]:min-h-11");
  });

  it("strips without overflow rely on easy-hit only (visual height unchanged)", async () => {
    view = await mount(<Strip variant="plain" />);
    expect(tab("overview").className).toBe("easy-hit");
  });

  it("host-classed tabs keep the touch target", async () => {
    const custom = TABS.map((item) => ({ ...item, className: "host-tab" }));
    view = await mount(<Strip tabs={custom} variant="plain" />);
    expect(tab("overview").className).toBe("easy-hit host-tab");
  });
});

describe("TabList · plain", () => {
  it("renders the indicator but no skin classes", async () => {
    view = await mount(<Strip variant="plain" className="host-strip" />);
    expect(view.host.querySelectorAll("[data-tab-indicator]")).toHaveLength(1);
    expect(indicator().style.transform).toBe(place(0, TAB_WIDTH));
    expect(byTestId(view.host, "strip").className).toBe("relative host-strip");
    // 只有触控命中区(结构类),没有皮肤。
    expect(tab("overview").className).toBe("easy-hit");
    expect(tab("orders").className).toBe("easy-hit");
  });
});

describe("TabList · keyboard and ARIA", () => {
  it("aria-label 缺省取文案目录(「页签」/ Tabs),labels.list 与宿主 aria-label 依次优先", async () => {
    view = await mount(<TabList idBase="d" tabs={TABS} activeKey="overview" onSelect={() => {}} testId="d" />);
    expect(byTestId(view.host, "d").getAttribute("aria-label")).toBe("页签");
    await view.rerender(<TabList idBase="d" tabs={TABS} activeKey="overview" onSelect={() => {}} locale="en" testId="d" />);
    expect(byTestId(view.host, "d").getAttribute("aria-label")).toBe("Tabs");
    await view.rerender(<TabList idBase="d" tabs={TABS} activeKey="overview" onSelect={() => {}} labels={{ list: "视图" }} testId="d" />);
    expect(byTestId(view.host, "d").getAttribute("aria-label")).toBe("视图");
    await view.rerender(<TabList idBase="d" aria-label="客户详情" tabs={TABS} activeKey="overview" onSelect={() => {}} labels={{ list: "视图" }} testId="d" />);
    expect(byTestId(view.host, "d").getAttribute("aria-label")).toBe("客户详情");
  });

  it.each(["underline", "plain"] as const)("keeps roving tabindex, arrows and panel wiring (%s)", async (variant) => {
    view = await mount(<Strip variant={variant} />);
    const list = byTestId(view.host, "strip");
    expect(list.getAttribute("role")).toBe("tablist");
    expect(list.getAttribute("aria-label")).toBe("Sections");
    expect(view.host.querySelectorAll('[role="tab"]')).toHaveLength(3);
    expect(tab("overview").id).toBe(tabTriggerId("t", "overview"));
    expect(tab("overview").getAttribute("aria-controls")).toBe(tabPanelId("t", "overview"));
    expect(tab("overview").tabIndex).toBe(0);
    expect(tab("orders").tabIndex).toBe(-1);
    expect(tab("orders").hasAttribute("aria-controls")).toBe(false);

    const press = async (key: string) => {
      await act(async () => {
        document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      });
    };
    tab("overview").focus();
    await press("ArrowRight");
    expect(tab("orders").getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(tab("orders"));
    await press("End");
    expect(tab("invoices").getAttribute("aria-selected")).toBe("true");
    await press("ArrowRight");
    expect(tab("overview").getAttribute("aria-selected")).toBe("true");
    await press("ArrowLeft");
    expect(tab("invoices").getAttribute("aria-selected")).toBe("true");
    await press("Home");
    expect(tab("overview").getAttribute("aria-selected")).toBe("true");
    expect(tab("overview").tabIndex).toBe(0);
  });

  it("forwards ref to the tablist element", async () => {
    const ref = createRef<HTMLDivElement>();
    view = await mount(<TabList idBase="t" aria-label="Sections" tabs={TABS} activeKey="overview" onSelect={() => {}} ref={ref} />);
    expect(ref.current?.getAttribute("role")).toBe("tablist");
  });
});

describe("TabList · count / disabled / testId / href / motion", () => {
  const RICH: readonly TabDefinition[] = [
    { key: "all", label: "全部", count: 12, testId: "rich-all" },
    { key: "mine", label: "我的", disabled: true, testId: "rich-mine" },
    { key: "team", label: "团队", testId: "rich-team" },
    { key: "docs", label: "文档", href: "/app/docs", testId: "rich-docs" },
  ];

  function RichStrip({ onSelect }: { onSelect?: (key: string) => void }) {
    const [active, setActive] = useState("all");
    return (
      <TabList
        idBase="r"
        aria-label="范围"
        tabs={RICH}
        activeKey={active}
        onSelect={(key) => {
          onSelect?.(key);
          setActive(key);
        }}
        testId="rich"
      />
    );
  }

  it("计数跟在标签后;testId 落在触发器上;禁用页签不可选、方向键跳过", async () => {
    view = await mount(<RichStrip />);
    const all = byTestId(view.host, "rich-all");
    expect(all.querySelector("[data-part='tab-count']")?.textContent).toBe("12");
    const mine = byTestId(view.host, "rich-mine");
    expect(mine.getAttribute("aria-disabled")).toBe("true");
    await click(mine);
    expect(mine.getAttribute("aria-selected")).toBe("false");
    all.focus();
    await act(async () => {
      all.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(byTestId(view.host, "rich-team").getAttribute("aria-selected")).toBe("true");
    expect(byTestId(view.host, "rich").getAttribute("role")).toBe("tablist");
  });

  it("href 页签渲染为链接,tab 属性齐全;方向键只移焦点不选中", async () => {
    const selected: string[] = [];
    view = await mount(<RichStrip onSelect={(key) => selected.push(key)} />);
    const docs = byTestId(view.host, "rich-docs");
    expect(docs.tagName).toBe("A");
    expect(docs.getAttribute("href")).toBe("/app/docs");
    expect(docs.getAttribute("role")).toBe("tab");
    expect(docs.id).toBe(tabTriggerId("r", "docs"));
    expect(docs.getAttribute("aria-selected")).toBe("false");
    expect(docs.getAttribute("tabindex")).toBe("-1");
    const team = byTestId(view.host, "rich-team");
    await click(team);
    team.focus();
    selected.length = 0;
    await act(async () => {
      team.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(document.activeElement).toBe(docs);
    expect(selected).toEqual([]);
  });

  it("motion=\"none\":下划线不挂过渡", async () => {
    view = await mount(<TabList idBase="t" aria-label="Sections" tabs={TABS} activeKey="overview" onSelect={() => {}} testId="strip" motion="none" />);
    await flushFrames();
    expect(indicator().className).not.toContain("transition-");
  });
});

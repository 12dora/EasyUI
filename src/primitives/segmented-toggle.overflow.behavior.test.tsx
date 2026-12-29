// @vitest-environment happy-dom
/**
 * 用户风险:分段切换自己把右端描边 / 圆角削掉(滚动层比轨道短),或计数晚到把筛选行撑宽、挤走后面的控件。
 * 核对:放得下时没有任何一层带 overflow;父容器确实放不下时只有选项行滚动、描边在外层轨道上;`countDigits` 预留的计数槽在计数到达前后同宽。
 */
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { SegmentedToggle, type SegmentedToggleOption } from "./segmented-toggle";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function render(node: ReactNode): Promise<HTMLDivElement> {
  view = await mount(node);
  return view.host;
}

type Key = "day" | "week" | "month";
const OPTIONS: SegmentedToggleOption<Key>[] = [
  { value: "day", label: "日" },
  { value: "week", label: "周" },
  { value: "month", label: "月" },
];

function buttons(host: ParentNode): HTMLButtonElement[] {
  return Array.from(host.querySelectorAll("button"));
}

function nth(host: ParentNode, index: number): HTMLButtonElement {
  const button = buttons(host)[index];
  if (!button) throw new Error(`Missing button #${index}`);
  return button;
}

const classesOf = (element: Element | null | undefined): string[] => (element?.getAttribute("class") ?? "").split(/\s+/);
const part = (root: Element, name: string): HTMLElement => {
  const element = root.querySelector<HTMLElement>(`[data-part='${name}']`);
  if (!element) throw new Error(`Missing [data-part='${name}']`);
  return element;
};

/**
 * happy-dom 不做布局:给选项行喂几何。选项行宽 `width`;选项等分 `content`(首个选项左缘 0,最后一个右缘 = content)。
 * `hitOverhang`:粗指针下最后一个选项的命中区(::after)伸出右侧的像素,只计入 scrollWidth —— 组件不该看它。
 */
function feedWidths(scroller: HTMLElement, content: number, width: number, hitOverhang = 0): void {
  const rect = (left: number, right: number) => ({ left, right, width: right - left, top: 0, bottom: 18, height: 18, x: left, y: 0, toJSON: () => ({}) }) as DOMRect;
  scroller.getBoundingClientRect = () => rect(0, width);
  // 选中滑块(span)是装饰,不是选项。
  const options = (Array.from(scroller.children) as HTMLElement[]).filter((child) => child.tagName === "BUTTON");
  options.forEach((option, index) => {
    option.getBoundingClientRect = () => rect((content / options.length) * index, (content / options.length) * (index + 1));
  });
  Object.defineProperty(scroller, "scrollWidth", { configurable: true, value: content + hitOverhang });
  Object.defineProperty(scroller, "clientWidth", { configurable: true, value: width });
}

/** 记下被观察的元素、可手动触发的 ResizeObserver 替身。 */
class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  observed: Element[] = [];
  constructor(readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.instances.push(this);
  }
  observe(target: Element) {
    this.observed.push(target);
  }
  unobserve() {}
  disconnect() {
    this.observed = [];
  }
  /** 已断开(disconnect)的观察器不再回调,与真实 ResizeObserver 一致。 */
  static live(): FakeResizeObserver[] {
    return FakeResizeObserver.instances.filter((instance) => instance.observed.length > 0);
  }
  static async fireAll(): Promise<void> {
    await act(async () => {
      for (const instance of FakeResizeObserver.live()) instance.callback([], instance as unknown as ResizeObserver);
    });
  }
}

/** 在 describe 顶层调用:每个用例换上可手动触发的 ResizeObserver,之后还原。 */
function useFakeResizeObserver(): void {
  const originalObserver = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
  beforeEach(() => {
    FakeResizeObserver.instances = [];
    Object.defineProperty(globalThis, "ResizeObserver", { configurable: true, writable: true, value: FakeResizeObserver });
  });
  afterEach(() => {
    if (originalObserver) Object.defineProperty(globalThis, "ResizeObserver", originalObserver);
    else delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
  });
}

describe("SegmentedToggle 不裁自己的描边 / 圆角", () => {
  useFakeResizeObserver();

  it("放得下时没有任何一层带 overflow;描边与圆角在不滚动的轨道上,选项行在轨道里面", async () => {
    const host = await render(<SegmentedToggle value="day" options={OPTIONS} onChange={() => undefined} aria-label="周期" testId="seg" />);
    const root = byTestId(host, "seg");
    const track = part(root, "segmented-track");
    const scroller = part(root, "segmented-scroller");
    expect(track.parentElement).toBe(root);
    expect(scroller.parentElement).toBe(track);
    expect(buttons(root).every((button) => button.parentElement === scroller)).toBe(true);
    expect(classesOf(track)).toEqual(expect.arrayContaining(["border", "rounded-[var(--radius-control)]", "bg-paper-subtle"]));
    for (const layer of [root, track, scroller]) {
      expect(classesOf(layer).some((cls) => cls.includes("overflow-"))).toBe(false);
    }
    expect(root.hasAttribute("data-overflowing")).toBe(false);
  });

  it("宿主的 dataOptionAttribute 与滑块同名也不影响溢出判定(按元素类型取选项)", async () => {
    const host = await render(<SegmentedToggle value="day" options={OPTIONS} onChange={() => undefined} aria-label="周期" testId="seg" dataOptionAttribute="data-tab-indicator" />);
    const root = byTestId(host, "seg");
    feedWidths(part(root, "segmented-scroller"), 360, 240);
    await FakeResizeObserver.fireAll();
    expect(root.getAttribute("data-overflowing")).toBe("true");
  });

  it("父容器放不下整条轨道时只有选项行横向滚动(轨道与根节点照旧不裁),让开后恢复", async () => {
    const host = await render(<SegmentedToggle value="day" options={OPTIONS} onChange={() => undefined} aria-label="周期" testId="seg" />);
    const root = byTestId(host, "seg");
    const scroller = part(root, "segmented-scroller");
    expect(FakeResizeObserver.instances.some((instance) => instance.observed.includes(scroller))).toBe(true);
    feedWidths(scroller, 360, 240);
    await FakeResizeObserver.fireAll();
    expect(root.getAttribute("data-overflowing")).toBe("true");
    expect(classesOf(scroller)).toEqual(expect.arrayContaining(["overflow-x-auto", "scrollbar-hide"]));
    // 滚动时纵向让出轨道内边距(选中项投影)与粗指针 13px(命中区),等量负外边距不占布局。
    expect(classesOf(scroller)).toEqual(
      expect.arrayContaining(["-my-0.5", "py-0.5", "[@media(pointer:coarse)]:-my-[13px]", "[@media(pointer:coarse)]:py-[13px]"]),
    );
    expect(classesOf(part(root, "segmented-track")).some((cls) => cls.includes("overflow-"))).toBe(false);
    expect(classesOf(root).some((cls) => cls.includes("overflow-"))).toBe(false);
    feedWidths(scroller, 240, 240);
    await FakeResizeObserver.fireAll();
    expect(root.hasAttribute("data-overflowing")).toBe(false);
    expect(classesOf(scroller)).not.toContain("overflow-x-auto");
  });

  it("多出不到 1px(亚像素取整)不进入滚动;量到 0 宽(隐藏)沿用上次判定", async () => {
    const host = await render(<SegmentedToggle value="day" options={OPTIONS} onChange={() => undefined} aria-label="周期" testId="seg" />);
    const root = byTestId(host, "seg");
    const scroller = part(root, "segmented-scroller");
    feedWidths(scroller, 241, 240);
    await FakeResizeObserver.fireAll();
    expect(root.hasAttribute("data-overflowing")).toBe(false);
    feedWidths(scroller, 300, 240);
    await FakeResizeObserver.fireAll();
    expect(root.getAttribute("data-overflowing")).toBe("true");
    feedWidths(scroller, 0, 0);
    await FakeResizeObserver.fireAll();
    expect(root.getAttribute("data-overflowing")).toBe("true");
  });

  it("选项变了(盒子没变、ResizeObserver 不触发)也在提交后重新量", async () => {
    const SHORT: SegmentedToggleOption<string>[] = [{ value: "a", label: "日" }, { value: "b", label: "周" }];
    const LONG: SegmentedToggleOption<string>[] = [...SHORT, { value: "c", label: "本财年至今累计" }];
    function Host() {
      const [options, setOptions] = useState(SHORT);
      return (
        <>
          <button type="button" data-test-id="more" onClick={() => setOptions(LONG)} />
          <SegmentedToggle value="a" options={options} onChange={() => undefined} aria-label="周期" testId="seg" />
        </>
      );
    }
    const host = await render(<Host />);
    const root = byTestId(host, "seg");
    const scroller = part(root, "segmented-scroller");
    // 每个选项 120 宽,内容宽度跟着选项个数走;可视宽度(父容器)不变。
    const spy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const index = this.parentElement === scroller ? Array.from(scroller.children).indexOf(this) : 0;
      const [left, right] = this === scroller ? [0, 240] : [index * 120, (index + 1) * 120];
      return { left, right, width: right - left, top: 0, bottom: 18, height: 18, x: left, y: 0, toJSON: () => ({}) } as DOMRect;
    });
    await FakeResizeObserver.fireAll();
    expect(root.hasAttribute("data-overflowing")).toBe(false);
    await click(byTestId(host, "more"));
    expect(root.getAttribute("data-overflowing")).toBe("true");
    spy.mockRestore();
  });
});

describe("SegmentedToggle 触屏命中区不触发滚动", () => {
  useFakeResizeObserver();

  it("粗指针:命中区(::after,44px)伸出最后一个窄选项的 6px 只进 scrollWidth,不算内容 —— 行里放得下就不滚动", async () => {
    // 窄屏实例:「周 / 月」两个 32px 选项,选项行 64px,scrollWidth 70。
    const TWO: SegmentedToggleOption<string>[] = [{ value: "week", label: "周" }, { value: "month", label: "月" }];
    const host = await render(<SegmentedToggle value="week" options={TWO} onChange={() => undefined} aria-label="视图" testId="seg" />);
    const root = byTestId(host, "seg");
    const scroller = part(root, "segmented-scroller");
    feedWidths(scroller, 64, 64, 6);
    expect(scroller.scrollWidth - scroller.clientWidth).toBe(6);
    await FakeResizeObserver.fireAll();
    // 选项总宽 == 选项行宽:不进入滚动,选项行不带 overflow(命中区也就不被裁)。
    expect(root.hasAttribute("data-overflowing")).toBe(false);
    expect(classesOf(scroller).some((cls) => cls.includes("overflow-"))).toBe(false);
    // 四个选项(月 / 季 / 年 / 区间)96px 同理;选项真的宽过选项行时照常滚动。
    feedWidths(scroller, 96, 96, 6);
    await FakeResizeObserver.fireAll();
    expect(root.hasAttribute("data-overflowing")).toBe(false);
    feedWidths(scroller, 96, 64, 6);
    await FakeResizeObserver.fireAll();
    expect(root.getAttribute("data-overflowing")).toBe("true");
  });
});

describe("SegmentedToggle 计数晚到(countDigits 预留宽度)", () => {
  const WITHOUT: SegmentedToggleOption<Key>[] = OPTIONS;
  const WITH: SegmentedToggleOption<Key>[] = [
    { value: "day", label: "日", count: 491 },
    { value: "week", label: "周", count: 0 },
    { value: "month", label: "月", count: 37 },
  ];
  const slots = (root: Element) => Array.from(root.querySelectorAll<HTMLElement>("[data-part='segmented-count']"));

  it("不给 countDigits:没有计数的选项不渲染计数槽(老用法不变)", async () => {
    const host = await render(<SegmentedToggle value="day" options={WITHOUT} onChange={() => undefined} aria-label="状态" testId="seg" />);
    expect(slots(byTestId(host, "seg"))).toHaveLength(0);
  });

  it("加载中每个选项都有等宽的空占位(读屏不读);计数到达后原位填入,槽的最小宽度不变", async () => {
    function Host() {
      const [options, setOptions] = useState(WITHOUT);
      return (
        <>
          <button type="button" data-test-id="arrive" onClick={() => setOptions(WITH)} />
          <SegmentedToggle value="day" options={options} onChange={() => undefined} aria-label="状态" testId="seg" countDigits={3} />
        </>
      );
    }
    const host = await render(<Host />);
    const root = byTestId(host, "seg");
    const before = slots(root);
    expect(before).toHaveLength(3);
    for (const slot of before) {
      expect(slot.textContent).toBe("");
      expect(slot.style.minWidth).toBe("3ch");
      expect(slot.getAttribute("data-pending")).toBe("true");
      expect(slot.getAttribute("aria-hidden")).toBe("true");
      expect(classesOf(slot)).toContain("tabular-nums");
    }
    expect(nth(root, 0).textContent).toBe("日");
    await click(byTestId(host, "arrive"));
    const after = slots(root);
    // 同一批节点原位更新(不重挂),最小宽度与加载中相同:控件不在首帧之后变宽。
    expect(after).toHaveLength(3);
    after.forEach((slot, index) => expect(slot).toBe(before[index]));
    expect(after.map((slot) => slot.textContent)).toEqual(["491", "0", "37"]);
    for (const slot of after) {
      expect(slot.style.minWidth).toBe("3ch");
      expect(slot.hasAttribute("data-pending")).toBe(false);
      expect(slot.hasAttribute("aria-hidden")).toBe(false);
    }
  });

  it("countDigits 归一:向上取整、封顶 6;0 / 负数 / NaN 视为不预留", async () => {
    const widthOf = async (digits: number) => {
      const host = await render(<SegmentedToggle value="day" options={WITHOUT} onChange={() => undefined} aria-label="状态" testId="seg" countDigits={digits} />);
      const width = slots(byTestId(host, "seg"))[0]?.style.minWidth ?? null;
      await view?.unmount();
      view = null;
      return width;
    };
    expect(await widthOf(2.2)).toBe("3ch");
    expect(await widthOf(40)).toBe("6ch");
    expect(await widthOf(0)).toBeNull();
    expect(await widthOf(-1)).toBeNull();
    expect(await widthOf(Number.NaN)).toBeNull();
  });
});

describe("SegmentedToggle 不在无关重渲染里读布局", () => {
  useFakeResizeObserver();

  it("同样的 props 重渲染(选项数组换了引用)不调 getBoundingClientRect;选中值变了才重量、不重连观察器;resize 回调里同步量", async () => {
    function Host() {
      const [tick, setTick] = useState(0);
      const [value, setValue] = useState<Key>("day");
      // 每次渲染都是新的选项数组(宿主内联写法),内容不变。
      const options = OPTIONS.map((option) => ({ ...option }));
      return (
        <>
          <button type="button" data-test-id="rerender" onClick={() => setTick(tick + 1)} />
          <button type="button" data-test-id="pick" onClick={() => setValue("week")} />
          <SegmentedToggle value={value} options={options} onChange={() => undefined} aria-label="周期" testId="seg" />
        </>
      );
    }
    const host = await render(<Host />);
    const root = byTestId(host, "seg");
    const scroller = part(root, "segmented-scroller");
    await FakeResizeObserver.fireAll();
    // 溢出检测的观察器:选项行 + 每个选项按钮(滑块的尺寸观察器只看选项行)。
    const scrollerObservers = () => FakeResizeObserver.live().filter((instance) => instance.observed.includes(scroller) && instance.observed.some((node) => node.tagName === "BUTTON"));
    const before = scrollerObservers();
    expect(before).toHaveLength(1);
    const spy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect");
    await click(byTestId(host, "rerender"));
    await click(byTestId(host, "rerender"));
    expect(spy).not.toHaveBeenCalled();
    await click(byTestId(host, "pick"));
    expect(spy.mock.calls.length).toBeGreaterThan(0);
    // 只换选中值不重连观察器。
    expect(scrollerObservers()).toEqual(before);
    // 尺寸回调里同步量(不再等一帧):一次回调,选项行量一次。
    spy.mockClear();
    await act(async () => {
      before[0]!.callback([], before[0] as unknown as ResizeObserver);
    });
    expect(spy.mock.instances.filter((node) => node === scroller)).toHaveLength(1);
    spy.mockRestore();
  });
});

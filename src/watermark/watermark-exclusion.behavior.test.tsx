// @vitest-environment happy-dom
/**
 * 用户风险:设置卡片预览框里叠着站点自己的明水印(看到的不是草稿);预览框半滚出滚动区时洞把顶栏 / 滚动区外的站点水印也挖掉;
 * 滚动 / 缩放后洞跟不上(露出缝或挖空框外);打印时洞还留在纸面上;逐帧轮询空耗;没有站点水印的宿主(陈列站)登记就报错;
 * 预览撤掉后站点水印仍缺一块。antd 部分(visible-mark)换成桩:只看覆盖层的 clip-path 编排。
 */
import { act, useRef, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";

vi.mock("./visible-mark", () => ({ VisibleMark: () => <i data-test-id="mark-stub" /> }));

import { EasyWatermark } from "./easy-watermark";
import { DEFAULT_WATERMARK_SETTINGS } from "./types";
import { exclusionClipPath, useWatermarkExclusion } from "./watermark-exclusion";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const identity = { name: "王小明" };
const ON = { ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled: true };

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) } as DOMRect;
}

/** 当前矩形表:包裹层 / 覆盖层、滚动区、框各一个,测试里改它来模拟滚动 / 缩放。 */
const rects = { layer: rect(0, 0, 800, 600), scroller: rect(0, 0, 800, 600), frame: rect(100, 50, 300, 200) };

function Frame({ enabled = true }: { enabled?: boolean }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useWatermarkExclusion(ref, enabled);
  return <div ref={ref} data-test-id="frame" />;
}

function Scroller({ children, overflow = "auto" }: { children: ReactNode; overflow?: string }) {
  return (
    <div data-test-id="scroller" style={{ overflow }}>
      {children}
    </div>
  );
}

let view: MountedView | null = null;
let rectReads = 0;
const observers: Array<{ callback: (entries: unknown[]) => void; targets: Element[]; disconnected: boolean }> = [];
const REAL_OBSERVER = globalThis.ResizeObserver;

class FakeResizeObserver {
  private readonly record: (typeof observers)[number];
  constructor(callback: (entries: unknown[]) => void) {
    this.record = { callback, targets: [], disconnected: false };
    observers.push(this.record);
  }
  observe(target: Element) {
    this.record.targets.push(target);
  }
  disconnect() {
    this.record.disconnected = true;
  }
  unobserve() {}
}

/** 触发 ResizeObserver:目标元素的新边框盒尺寸(同时要先改好 rects)。 */
async function resized(testId: string, width: number, height: number) {
  await act(async () => {
    for (const record of observers) {
      for (const target of record.targets) {
        if (!record.disconnected && (target as HTMLElement).dataset.testId === testId) {
          record.callback([{ target, borderBoxSize: [{ inlineSize: width, blockSize: height }], contentRect: { width, height } }]);
        }
      }
    }
  });
}

async function scrolled(testId = "scroller") {
  await act(async () => {
    document.querySelector(`[data-test-id='${testId}']`)!.dispatchEvent(new Event("scroll"));
  });
}

async function frames(count = 2) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(20 * count);
  });
}

function layer(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-test-id='wm-visible']");
}

function clip(): string {
  return layer()!.style.getPropertyValue("clip-path");
}

function site(enabled = true, children?: ReactNode) {
  return (
    <EasyWatermark settings={ON} identity={identity} testId="wm">
      <Scroller>{children ?? <Frame enabled={enabled} />}</Scroller>
    </EasyWatermark>
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame"] });
  observers.length = 0;
  rectReads = 0;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = FakeResizeObserver;
  rects.layer = rect(0, 0, 800, 600);
  rects.scroller = rect(0, 0, 800, 600);
  rects.frame = rect(100, 50, 300, 200);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    rectReads += 1;
    const id = this.dataset.testId;
    if (id === "wm-visible" || id === "wm") return rects.layer;
    if (id === "scroller") return rects.scroller;
    if (id === "frame") return rects.frame;
    return rect(0, 0, 0, 0);
  });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
  vi.useRealTimers();
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = REAL_OBSERVER;
});

describe("exclusionClipPath", () => {
  it("没有有效的洞 = 空串;每个洞相对覆盖层左上角取 px,洞与洞之间回到原点", () => {
    expect(exclusionClipPath(rect(0, 0, 10, 10), [])).toBe("");
    expect(exclusionClipPath(rect(0, 0, 10, 10), [rect(1, 1, 0, 5)])).toBe("");
    const clip = exclusionClipPath(rect(10, 20, 800, 600), [rect(110, 70, 300, 200), rect(500, 100, 50, 50)]);
    expect(clip.startsWith("polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ")).toBe(true);
    expect(clip).toContain("100px 50px, 400px 50px, 400px 250px, 100px 250px, 100px 50px, 0 0");
    expect(clip).toContain("490px 80px, 540px 80px, 540px 130px, 490px 130px, 490px 80px, 0 0");
  });
});

describe("EasyWatermark 明水印让位", () => {
  it("登记的节点在明水印覆盖层上挖洞,框外照常铺满", async () => {
    view = await mount(site());
    expect(clip()).toContain("polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0");
    expect(clip()).toContain("100px 50px, 400px 50px, 400px 250px, 100px 250px, 100px 50px");
  });

  it("框半滚出滚动区:洞只挖滚动区内可见的那一半,不碰滚动区外(顶栏)的站点水印", async () => {
    rects.scroller = rect(0, 100, 800, 500);
    view = await mount(site());
    // 框 y 50..250,滚动区从 y 100 起 → 洞 y 100..250
    expect(clip()).toContain("100px 100px, 400px 100px, 400px 250px, 100px 250px, 100px 100px");
    expect(clip()).not.toContain("100px 50px");
    // 继续往上滚:只剩 y 100..130
    rects.frame = rect(100, -70, 300, 200);
    await scrolled();
    expect(clip()).toContain("100px 100px, 400px 100px, 400px 130px, 100px 130px, 100px 100px");
  });

  it("框完全滚出滚动区(与可见区无交集):不挖洞,滚回来再挖", async () => {
    rects.scroller = rect(0, 100, 800, 500);
    view = await mount(site());
    expect(clip()).not.toBe("");
    rects.frame = rect(100, -300, 300, 200);
    await scrolled();
    expect(clip()).toBe("");
    rects.frame = rect(100, 150, 300, 200);
    await scrolled();
    expect(clip()).toContain("100px 150px, 400px 150px, 400px 350px, 100px 350px");
  });

  it("只裁剪横向的祖先(overflow-x)只收窄横向", async () => {
    rects.scroller = rect(150, 100, 100, 100);
    view = await mount(
      <EasyWatermark settings={ON} identity={identity} testId="wm">
        <div data-test-id="scroller" style={{ overflowX: "hidden" }}>
          <Frame />
        </div>
      </EasyWatermark>,
    );
    // 横向收窄到 150..250;纵向不裁剪,仍是框的 50..250
    expect(clip()).toContain("150px 50px, 250px 50px, 250px 250px, 150px 250px, 150px 50px");
  });

  it("洞同样被覆盖层自身的矩形限制", async () => {
    rects.layer = rect(0, 0, 300, 600);
    view = await mount(site());
    expect(clip()).toContain("100px 50px, 300px 50px, 300px 250px, 100px 250px, 100px 50px");
  });

});

describe("EasyWatermark 明水印让位 · 重算触发", () => {
  it("不轮询:没有定时器 / rAF,空闲时不再读取矩形;滚动 / 缩放 / 尺寸变化才重算,位置不变不重写", async () => {
    view = await mount(site(false));
    const timers = vi.getTimerCount();
    await view.rerender(site(true));
    // 看门狗等其他定时器之外,让位不增加任何定时器 / rAF
    expect(vi.getTimerCount()).toBe(timers);
    const reads = rectReads;
    await frames(30);
    expect(rectReads).toBe(reads);
    const setter = vi.spyOn(layer()!.style, "setProperty");
    await scrolled();
    expect(setter).not.toHaveBeenCalled();
    rects.frame = rect(100, 10, 300, 200);
    await scrolled();
    expect(clip()).toContain("100px 10px, 400px 10px, 400px 210px, 100px 210px, 100px 10px");
    // 窗口缩放:包裹层变窄、框变小
    rects.layer = rect(0, 0, 640, 600);
    rects.frame = rect(100, 10, 200, 100);
    await act(async () => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(clip()).toContain("300px 10px, 300px 110px");
  });

  it("框 / 包裹层自己的尺寸变化(折叠 / 动画)经 ResizeObserver 重算,不靠滚动", async () => {
    view = await mount(site());
    rects.frame = rect(100, 50, 300, 80);
    await resized("frame", 300, 80);
    expect(clip()).toContain("400px 130px, 100px 130px");
    rects.layer = rect(0, 0, 350, 600);
    await resized("wm", 350, 600);
    expect(clip()).toContain("100px 50px, 350px 50px");
  });

});

describe("EasyWatermark 明水印让位 · 打印与登记生命周期", () => {
  it("打印:beforeprint 去掉洞(纸面上站点水印完整),afterprint 按当前位置重新挖;打印期间滚动不写", async () => {
    view = await mount(site());
    expect(clip()).not.toBe("");
    await act(async () => {
      window.dispatchEvent(new Event("beforeprint"));
    });
    expect(clip()).toBe("");
    rects.frame = rect(100, 20, 300, 200);
    await scrolled();
    expect(clip()).toBe("");
    await act(async () => {
      window.dispatchEvent(new Event("afterprint"));
    });
    expect(clip()).toContain("100px 20px, 400px 20px");
  });

  it("撤掉最后一个登记 = 整层复原并摘掉监听:之后滚动 / 缩放 / 打印都不再动覆盖层", async () => {
    view = await mount(site(false));
    expect(clip()).toBe("");
    await view.rerender(site(true));
    expect(clip()).not.toBe("");
    await view.rerender(site(false));
    expect(clip()).toBe("");
    const setter = vi.spyOn(layer()!.style, "setProperty");
    rects.frame = rect(100, 10, 300, 200);
    await scrolled();
    await act(async () => {
      window.dispatchEvent(new Event("resize"));
      window.dispatchEvent(new Event("beforeprint"));
      window.dispatchEvent(new Event("afterprint"));
    });
    expect(setter).not.toHaveBeenCalled();
    expect(clip()).toBe("");
  });

  it("明水印后开 / 关再开:覆盖层出现后补上洞", async () => {
    view = await mount(
      <EasyWatermark settings={DEFAULT_WATERMARK_SETTINGS} identity={identity} testId="wm">
        <Frame />
      </EasyWatermark>,
    );
    expect(layer()).toBeNull();
    await view.rerender(
      <EasyWatermark settings={ON} identity={identity} testId="wm">
        <Frame />
      </EasyWatermark>,
    );
    expect(clip()).toContain("100px 50px");
  });

  it("没有站点水印(祖先无 EasyWatermark)时登记是空操作:不挂监听、不观察", async () => {
    const add = vi.spyOn(document, "addEventListener");
    view = await mount(<Frame />);
    await frames();
    expect(vi.getTimerCount()).toBe(0);
    expect(add.mock.calls.filter(([type]) => type === "scroll")).toHaveLength(0);
    expect(observers.filter((record) => record.targets.length > 0)).toHaveLength(0);
  });

  it("预览自己的 EasyWatermark 不受外层让位影响:内层覆盖层不挖洞", async () => {
    view = await mount(
      <EasyWatermark settings={ON} identity={identity} testId="wm">
        <Frame />
        <EasyWatermark settings={ON} identity={identity} testId="inner">
          <p>示意</p>
        </EasyWatermark>
      </EasyWatermark>,
    );
    const inner = document.querySelector<HTMLElement>("[data-test-id='inner-visible']")!;
    expect(inner.style.getPropertyValue("clip-path")).toBe("");
    expect(clip()).not.toBe("");
  });
});

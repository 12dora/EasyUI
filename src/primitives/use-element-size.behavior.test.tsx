// @vitest-environment happy-dom
/**
 * User risk: 全库量尺寸只走这一个钩子(图表量宽、截断、吸底栏、页签指示、浮窗停靠)。它错一次,
 * 图表画成默认宽、截断提示不出、吸底栏挡住最后一行。盯:首帧同步量到、ResizeObserver 跟随、
 * 亚像素抖动不重渲染、量到 0 返回 fallback、停用 / 卸载断开观察。
 */
import { act, memo, useCallback, useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { useElementSize, type ElementSize, type UseElementSizeOptions } from "./use-element-size";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Callback = (entries: { target: Element; contentRect: { width: number; height: number }; borderBoxSize?: { inlineSize: number; blockSize: number }[] }[]) => void;

const observers: { callback: Callback; targets: Element[]; boxes: Array<ResizeObserverBoxOptions | undefined>; disconnected: boolean }[] = [];
const REAL = globalThis.ResizeObserver;

class FakeResizeObserver {
  private readonly record: (typeof observers)[number];
  constructor(callback: Callback) {
    this.record = { callback, targets: [], boxes: [], disconnected: false };
    observers.push(this.record);
  }
  observe(target: Element, options?: ResizeObserverOptions) {
    this.record.targets.push(target);
    this.record.boxes.push(options?.box);
  }
  disconnect() {
    this.record.disconnected = true;
  }
  unobserve() {}
}

function resize(width: number, height: number, border?: { inlineSize: number; blockSize: number }) {
  const live = observers.filter((o) => !o.disconnected);
  act(() => {
    for (const o of live) o.callback(o.targets.map((target) => ({ target, contentRect: { width, height }, borderBoxSize: border ? [border] : undefined })));
  });
}

let seen: ElementSize[] = [];
let view: MountedView | null = null;

function Probe({ options }: { options?: UseElementSizeOptions }) {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const size = useElementSize(node, options);
  seen.push(size);
  return <div ref={setNode} data-test-id="probe">{`${size.width}x${size.height}`}</div>;
}

beforeEach(() => {
  observers.length = 0;
  seen = [];
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = FakeResizeObserver;
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = REAL;
});

describe("useElementSize", () => {
  it("量到 0 时返回 fallback,ResizeObserver 回报后跟随", async () => {
    view = await mount(<Probe options={{ fallback: { width: 640, height: 0 } }} />);
    expect(seen.at(-1)).toEqual({ width: 640, height: 0 });
    resize(320, 120);
    expect(seen.at(-1)).toEqual({ width: 320, height: 120 });
  });

  it("axis=\"width\":只跟踪宽度,高度变化沿用原尺寸对象(不触发子树重渲染),height 恒为 0", async () => {
    view = await mount(<Probe options={{ axis: "width" }} />);
    resize(300, 100);
    expect(seen.at(-1)).toEqual({ width: 300, height: 0 });
    const before = seen.at(-1);
    resize(300, 480);
    expect(seen.at(-1)).toBe(before);
    resize(320, 480);
    expect(seen.at(-1)).toEqual({ width: 320, height: 0 });
  });

  it("亚像素抖动(< hysteresis)沿用原尺寸对象", async () => {
    view = await mount(<Probe />);
    resize(300, 100);
    const before = seen.at(-1);
    resize(300.3, 100.2);
    expect(seen.at(-1)).toBe(before);
    resize(302, 100);
    expect(seen.at(-1)).toEqual({ width: 302, height: 100 });
  });

  it("box=border 以 border-box 选项订阅并读 borderBoxSize", async () => {
    view = await mount(<Probe options={{ box: "border" }} />);
    expect(observers[0]?.boxes).toEqual(["border-box"]);
    resize(300, 100, { inlineSize: 320, blockSize: 110 });
    expect(seen.at(-1)).toEqual({ width: 320, height: 110 });
  });

  it("enabled=false 不观察;卸载断开", async () => {
    view = await mount(<Probe options={{ enabled: false }} />);
    expect(observers).toHaveLength(0);
    await view.unmount();
    view = await mount(<Probe />);
    expect(observers.filter((o) => !o.disconnected)).toHaveLength(1);
    await view.unmount();
    view = null;
    expect(observers.every((o) => o.disconnected)).toBe(true);
  });
});

describe("useElementSize select", () => {
  it("select:返回派生值,同侧变化沿用原值(子组件不重渲染),跨越时才变;宽度 0 可沿用上次结果", async () => {
    const results: Array<"narrow" | "wide" | undefined> = [];
    let childRenders = 0;
    const Child = memo(function Child({ mode }: { mode: string | undefined }) {
      childRenders += 1;
      return <span>{mode}</span>;
    });
    function Selecting() {
      const [node, setNode] = useState<HTMLDivElement | null>(null);
      const mode = useElementSize(node, {
        axis: "width",
        // 内联函数:不应重连 ResizeObserver
        select: (size, previous: "narrow" | "wide" | undefined) => (size.width === 0 ? previous : size.width < 500 ? "narrow" : "wide"),
      });
      results.push(mode);
      return (
        <div ref={setNode}>
          <Child mode={mode} />
        </div>
      );
    }
    view = await mount(<Selecting />);
    resize(420, 100);
    expect(results.at(-1)).toBe("narrow");
    const renders = results.length;
    const children = childRenders;
    resize(460, 100);
    resize(460, 300);
    expect(results).toHaveLength(renders);
    expect(childRenders).toBe(children);
    resize(0, 0);
    expect(results.at(-1)).toBe("narrow");
    expect(results).toHaveLength(renders);
    resize(900, 100);
    expect(results.at(-1)).toBe("wide");
    expect(observers.filter((o) => !o.disconnected)).toHaveLength(1);
    expect(observers).toHaveLength(1);
  });

  it("select + equal:按 equal 判定结果是否变化", async () => {
    const results: { bucket: number }[] = [];
    function Bucketed() {
      const [node, setNode] = useState<HTMLDivElement | null>(null);
      const value = useElementSize(node, {
        select: (size) => ({ bucket: Math.floor(size.width / 100) }),
        equal: (a, b) => a.bucket === b.bucket,
      });
      if (value) results.push(value);
      return <div ref={setNode} />;
    }
    view = await mount(<Bucketed />);
    resize(310, 10);
    const first = results.at(-1);
    resize(350, 10);
    expect(results.at(-1)).toBe(first);
    resize(420, 10);
    expect(results.at(-1)).toEqual({ bucket: 4 });
  });

  it("select 换了引用(外部参数变了):用最近一次测量值重算,不重连观察", async () => {
    const results: boolean[] = [];
    function Threshold({ limit }: { limit: number }) {
      const [node, setNode] = useState<HTMLDivElement | null>(null);
      const select = useCallback((size: ElementSize) => size.width < limit, [limit]);
      const narrow = useElementSize(node, { select });
      if (narrow !== undefined) results.push(narrow);
      return <div ref={setNode} />;
    }
    view = await mount(<Threshold limit={500} />);
    resize(450, 10);
    expect(results.at(-1)).toBe(true);
    await view.rerender(<Threshold limit={400} />);
    expect(results.at(-1)).toBe(false);
    expect(observers).toHaveLength(1);
  });
  it("内联 select 返回嵌套的新对象且不给 equal:重渲染只随真实尺寸变化,父组件重渲染不循环", async () => {
    let renders = 0;
    function Boxed({ tick }: { tick: number }) {
      const [node, setNode] = useState<HTMLDivElement | null>(null);
      const value = useElementSize(node, { axis: "width", select: (size) => ({ wide: size.width >= 500, list: [size.width >= 500], nested: { width: size.width } }) });
      renders += 1;
      return <div ref={setNode} data-tick={tick}>{String(value?.wide)}</div>;
    }
    view = await mount(<Boxed tick={0} />);
    resize(420, 10);
    const settled = renders;
    for (let tick = 1; tick <= 3; tick += 1) await view.rerender(<Boxed tick={tick} />);
    expect(renders).toBe(settled + 3);
    // 嵌套结果浅比较不等价:每次真实尺寸变化重渲染一次,不多
    resize(460, 10);
    expect(renders).toBe(settled + 4);
    resize(460, 80);
    expect(renders).toBe(settled + 4);
    resize(900, 10);
    expect(renders).toBe(settled + 5);
  });

  it("内联 select 返回扁平新对象:浅比较等价时沿用上次的引用,同侧尺寸变化不重渲染", async () => {
    const values: unknown[] = [];
    function Flat() {
      const [node, setNode] = useState<HTMLDivElement | null>(null);
      const value = useElementSize(node, { select: (size) => ({ wide: size.width >= 500 }) });
      values.push(value);
      return <div ref={setNode} />;
    }
    view = await mount(<Flat />);
    resize(420, 10);
    const count = values.length;
    const first = values.at(-1);
    resize(460, 10);
    expect(values).toHaveLength(count);
    await view.rerender(<Flat />);
    expect(values.at(-1)).toBe(first);
    resize(900, 10);
    expect(values.at(-1)).toEqual({ wide: true });
  });
});

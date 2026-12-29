// @vitest-environment happy-dom
/**
 * User risk: 页签条前面某个页签自己变宽(条宽不变),选中页签被推开而指示条停在旧位置。
 * 盯:传一组元素时每个都被观察,任一元素变化都让结果变化(重渲染),换数组才重新观察。
 */
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { useElementSize, useElementSizeVersion, type ElementSize } from "./use-element-size";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Callback = (entries: { target: Element; contentRect: { width: number; height: number } }[]) => void;
const observers: { callback: Callback; targets: Element[]; disconnected: boolean }[] = [];
const REAL = globalThis.ResizeObserver;

class FakeResizeObserver {
  private readonly record: (typeof observers)[number];
  constructor(callback: Callback) {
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

let seen: ElementSize[] = [];
let view: MountedView | null = null;

function Probe() {
  const [nodes, setNodes] = useState<readonly Element[]>([]);
  const size = useElementSize(nodes);
  seen.push(size);
  return (
    <div
      ref={(node) => {
        if (node && nodes.length === 0) setNodes(Array.from(node.children));
      }}
    >
      <span data-test-id="a" />
      <span data-test-id="b" />
    </div>
  );
}

let versions: number[] = [];

function VersionProbe() {
  const [nodes, setNodes] = useState<readonly Element[]>([]);
  versions.push(useElementSizeVersion(nodes));
  return (
    <div
      ref={(node) => {
        if (node && nodes.length === 0) setNodes(Array.from(node.children));
      }}
    >
      <span />
      <span />
    </div>
  );
}

beforeEach(() => {
  versions = [];
  observers.length = 0;
  seen = [];
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = FakeResizeObserver;
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = REAL;
});

describe("useElementSize · 一组元素", () => {
  it("观察每个元素;任一元素变化,结果(宽高之和)随之变化", async () => {
    view = await mount(<Probe />);
    const live = observers.filter((o) => !o.disconnected);
    expect(live).toHaveLength(1);
    expect(live[0]?.targets).toHaveLength(2);
    const [a, b] = live[0]!.targets;
    act(() => live[0]!.callback([{ target: a!, contentRect: { width: 40, height: 20 } }, { target: b!, contentRect: { width: 60, height: 20 } }]));
    expect(seen.at(-1)).toEqual({ width: 100, height: 40 });
    act(() => live[0]!.callback([{ target: a!, contentRect: { width: 70, height: 20 } }]));
    expect(seen.at(-1)).toEqual({ width: 130, height: 40 });
  });
});

describe("useElementSizeVersion · 一组元素逐个比较", () => {
  it("一个变宽、另一个同时等量变窄(总和不变)也算变化;亚像素抖动不算", async () => {
    view = await mount(<VersionProbe />);
    const live = observers.filter((o) => !o.disconnected);
    expect(live).toHaveLength(1);
    const [a, b] = live[0]!.targets;
    act(() => live[0]!.callback([{ target: a!, contentRect: { width: 40, height: 20 } }, { target: b!, contentRect: { width: 60, height: 20 } }]));
    const afterFirst = versions.at(-1)!;
    expect(afterFirst).toBeGreaterThan(0);
    act(() => live[0]!.callback([{ target: a!, contentRect: { width: 60, height: 20 } }, { target: b!, contentRect: { width: 40, height: 20 } }]));
    expect(versions.at(-1)).toBe(afterFirst + 1);
    act(() => live[0]!.callback([{ target: a!, contentRect: { width: 60.2, height: 20 } }]));
    expect(versions.at(-1)).toBe(afterFirst + 1);
  });
});

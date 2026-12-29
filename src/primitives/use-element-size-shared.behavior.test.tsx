// @vitest-environment happy-dom
/**
 * 用户风险:共用 ResizeObserver 把一次回调里的条目拆成单条逐个派发,观察 m 个元素的订阅者
 * 在同一次回调里被调 m 次、每次都把 m 个尺寸重新汇总一遍(一屏几百个省略单元格时放大成 m²)。
 * 盯:一次回调里同一订阅者的条目归成一批,只换算一次;结果仍是各元素尺寸之和。
 */
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { useElementSize, type ElementSize } from "./use-element-size";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Entry = { target: Element; contentRect: { width: number; height: number } };
type Callback = (entries: Entry[]) => void;
const callbacks: Callback[] = [];
const REAL = globalThis.ResizeObserver;

class FakeResizeObserver {
  constructor(callback: Callback) {
    callbacks.push(callback);
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}

let selectCalls = 0;
let latest: number | undefined;
let view: MountedView | null = null;

/** 模块级 select:引用稳定,渲染期只在版本号变了时重算一次。 */
function widthOf(size: ElementSize): number {
  selectCalls += 1;
  return size.width;
}

function Probe() {
  const [nodes, setNodes] = useState<readonly Element[]>([]);
  latest = useElementSize(nodes, { shared: true, select: widthOf });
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

beforeEach(() => {
  callbacks.length = 0;
  selectCalls = 0;
  latest = undefined;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = FakeResizeObserver;
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = REAL;
});

describe("useElementSize shared observer", () => {
  it("delivers one batch per subscriber per callback", async () => {
    view = await mount(<Probe />);
    expect(callbacks).toHaveLength(1);
    const [a, b] = Array.from(view.host.querySelectorAll("span"));
    selectCalls = 0;
    await act(async () => {
      callbacks[0]!([
        { target: a!, contentRect: { width: 30, height: 10 } },
        { target: b!, contentRect: { width: 50, height: 10 } },
      ]);
    });
    expect(latest).toBe(80);
    // 一批换算一次 + 版本号变了渲染期重算一次;逐条派发会是三次。
    expect(selectCalls).toBe(2);
  });
});

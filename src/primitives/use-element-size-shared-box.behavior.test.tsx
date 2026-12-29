// @vitest-environment happy-dom
/**
 * 用户风险:共用观察器只按元素分表、不按盒模型分池时,同一节点上一个订阅看内容盒、另一个看边框盒,
 * 后订阅的拿不到自己那种盒的通知(只改边框厚度时边框盒订阅不更新,补偿 / 紧凑判断停在旧值)。
 * 盯:两种盒各自一个共用观察器、用真实的 box 选项订阅;各自的变化只通知对应订阅;卸载一方另一方照常。
 */
import { act, useMemo, useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { useElementSize, useElementSizeVersion } from "./use-element-size";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Entry = {
  target: Element;
  contentRect: { width: number; height: number };
  borderBoxSize?: { inlineSize: number; blockSize: number }[];
};
type Callback = (entries: Entry[]) => void;
interface Fake {
  callback: Callback;
  boxes: string[];
  disconnected: boolean;
}
const observers: Fake[] = [];
const REAL = globalThis.ResizeObserver;

class FakeResizeObserver {
  private readonly fake: Fake;
  constructor(callback: Callback) {
    this.fake = { callback, boxes: [], disconnected: false };
    observers.push(this.fake);
  }
  observe(_element: Element, options?: ResizeObserverOptions) {
    this.fake.boxes.push(options?.box ?? "content-box");
  }
  unobserve() {}
  disconnect() {
    this.fake.disconnected = true;
  }
}

let width: number | undefined;
/** 模块级 select:引用稳定。 */
const widthOf = (size: { width: number }) => size.width;
let version = 0;

function Probe({ withVersion }: { withVersion: boolean }) {
  const [node, setNode] = useState<Element | null>(null);
  const target = useMemo(() => (node ? [node] : []), [node]);
  width = useElementSize(target, { shared: true, select: widthOf });
  version = useElementSizeVersion(target, { shared: true, box: "border", enabled: withVersion });
  return <div ref={(element) => element && element !== node && setNode(element)} data-test-id="node" />;
}

const of = (box: string) => observers.find((item) => item.boxes.includes(box) && !item.disconnected);
let view: MountedView | null = null;

beforeEach(() => {
  observers.length = 0;
  width = undefined;
  version = 0;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = FakeResizeObserver;
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = REAL;
});

describe("共用观察器按盒模型分池", () => {
  it("内容盒与边框盒各自订阅、各自通知;卸载一方另一方仍收到", async () => {
    view = await mount(<Probe withVersion />);
    const node = view.host.querySelector('[data-test-id="node"]')!;
    const content = of("content-box");
    const border = of("border-box");
    expect(content).toBeDefined();
    expect(border).toBeDefined();
    expect(content).not.toBe(border);

    const before = version;
    await act(async () => {
      border!.callback([{ target: node, contentRect: { width: 100, height: 20 }, borderBoxSize: [{ inlineSize: 120, blockSize: 20 }] }]);
    });
    expect(version).toBe(before + 1);
    const sized = width;

    await act(async () => {
      content!.callback([{ target: node, contentRect: { width: 90, height: 20 } }]);
    });
    expect(width).toBe(90);
    expect(width).not.toBe(sized);
    expect(version).toBe(before + 1);

    await act(async () => view!.rerender(<Probe withVersion={false} />));
    expect(border!.disconnected).toBe(true);
    await act(async () => {
      content!.callback([{ target: node, contentRect: { width: 70, height: 20 } }]);
    });
    expect(width).toBe(70);
  });
});

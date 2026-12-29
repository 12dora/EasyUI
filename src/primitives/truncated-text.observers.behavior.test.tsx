// @vitest-environment happy-dom
/**
 * 用户风险:一屏上百个 TruncatedText 各自 new 一个 ResizeObserver,低端机滚动 / 缩放时观察器回调成本线性放大。
 * 截断检测挂在全库共用的观察器上:不论实例数,只创建一个观察器,每个实例各登记自己的元素,卸载后全部退订并断开。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { TruncatedText } from "./truncated-text";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface ObserverRecord {
  observed: Set<Element>;
  disconnected: boolean;
}

const records: ObserverRecord[] = [];
const REAL = globalThis.ResizeObserver;

class FakeResizeObserver {
  private readonly record: ObserverRecord = { observed: new Set(), disconnected: false };
  constructor() {
    records.push(this.record);
  }
  observe(target: Element) {
    this.record.observed.add(target);
  }
  unobserve(target: Element) {
    this.record.observed.delete(target);
  }
  disconnect() {
    this.record.disconnected = true;
    this.record.observed.clear();
  }
}

let view: MountedView | null = null;

beforeEach(() => {
  records.length = 0;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = FakeResizeObserver;
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = REAL;
});

const COUNT = 60;

function List() {
  return (
    <ul>
      {Array.from({ length: COUNT }, (_, index) => (
        <li key={index}>
          <TruncatedText testId={`t-${index}`}>{`名称 ${index}`}</TruncatedText>
        </li>
      ))}
    </ul>
  );
}

describe("TruncatedText 共用 ResizeObserver", () => {
  it("许多实例只创建一个观察器,每个文本节点各登记一次", async () => {
    view = await mount(<List />);
    expect(records).toHaveLength(1);
    expect(records[0].observed.size).toBe(COUNT);
    expect(records[0].observed.has(view.host.querySelector("[data-test-id='t-0']") as Element)).toBe(true);
  });

  it("卸载后全部退订,共用观察器随最后一个订阅者断开", async () => {
    view = await mount(<List />);
    await view.unmount();
    view = null;
    expect(records.every((record) => record.disconnected)).toBe(true);
  });
});

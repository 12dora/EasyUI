// @vitest-environment happy-dom
/**
 * 用户风险: 区间选择器两个输入框的 test id / 读屏名称写错、不跟随组名,或每次渲染都重写属性。
 * 用最小的假选择器(两个 input + nativeElement)验证写入时机。
 */
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { useRangeAnchors, type RangeNames } from "./field-range-anchors";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

function FakeRange({ testId, group, tick, startId = "a", labelId }: { testId?: string; group?: string; tick: number; startId?: string; labelId?: string }) {
  const holder = useRef<HTMLDivElement | null>(null);
  const names: RangeNames = { start: "开始", end: "结束", group, labelId };
  const ref = useRangeAnchors(testId, undefined, names, startId);
  const instance = {
    get nativeElement() {
      return holder.current;
    },
  };
  return (
    <div ref={(node) => { holder.current = node; (ref as (value: unknown) => void)(node ? instance : null); }} data-tick={tick}>
      <input id={startId} />
      <input />
    </div>
  );
}

function inputs(): HTMLInputElement[] {
  return Array.from(document.querySelectorAll("input"));
}

describe("useRangeAnchors", () => {
  it("写入 start / end 的 test id 与名称,结束框补不重复的 id", async () => {
    view = await mount(<FakeRange testId="r" tick={0} />);
    const [start, end] = inputs();
    expect(start.getAttribute("data-test-id")).toBe("r-start");
    expect(end.getAttribute("data-test-id")).toBe("r-end");
    expect(start.getAttribute("aria-label")).toBe("开始");
    expect(end.getAttribute("aria-label")).toBe("结束");
    expect(end.id).toBe("a-end");
  });

  it("开始框 id 变了:结束框的派生 id 与 aria-labelledby 随之重写", async () => {
    view = await mount(<FakeRange testId="r" labelId="lbl" tick={0} startId="a" />);
    expect(inputs()[1].id).toBe("a-end");
    expect(inputs()[1].getAttribute("aria-labelledby")).toBe("lbl a-end");
    await view.rerender(<FakeRange testId="r" labelId="lbl" tick={1} startId="b" />);
    expect(inputs()[1].id).toBe("b-end");
    expect(inputs()[0].getAttribute("aria-labelledby")).toBe("lbl b");
    expect(inputs()[1].getAttribute("aria-labelledby")).toBe("lbl b-end");
  });

  it("参数没变的重渲染不再写属性;组名变了才重写", async () => {
    view = await mount(<FakeRange testId="r" tick={0} />);
    const setAttribute = vi.spyOn(Element.prototype, "setAttribute");
    await view.rerender(<FakeRange testId="r" tick={1} />);
    expect(setAttribute.mock.calls.filter(([name]) => ["data-test-id", "aria-label", "aria-labelledby", "id"].includes(name))).toHaveLength(0);
    await view.rerender(<FakeRange testId="r" group="班次" tick={1} />);
    expect(inputs()[0].getAttribute("aria-label")).toBe("班次 开始");
    expect(inputs()[1].getAttribute("aria-label")).toBe("班次 结束");
  });
});


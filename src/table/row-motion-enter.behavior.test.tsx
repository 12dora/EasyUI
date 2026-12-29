// @vitest-environment happy-dom
/**
 * 用户风险:行入场在首屏 / 空表首批数据 / 翻页整页替换时整表闪一遍;或 animationend 丢失时类一直挂着。
 * 只有「已有行的列表里新增一行」才播入场(缺省开),播完(或兜底计时)摘类;关掉或动效关掉时不播。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MOTION_PRESETS } from "../motion-policy";
import { ROW_ENTER_CLASS } from "./row-motion";
import { animationEnd, keysWithClass, MotionProbe as Probe, rowWithKey, type MotionRow as Row } from "./row-motion-test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A: Row = { id: "a" };
const B: Row = { id: "b" };
const C: Row = { id: "c" };
const D: Row = { id: "d" };

let view: MountedView | null = null;
beforeEach(() => installReducedMotion(false));
afterEach(async () => {
  vi.useRealTimers();
  await view?.unmount();
  view = null;
  installReducedMotion(false);
});

const entering = (host: ParentNode) => keysWithClass(host, ROW_ENTER_CLASS);

describe("行入场:新增一行", () => {
  it("缺省开:已有行的列表里新增的行带类,宿主类名保留,animationend 后摘掉", async () => {
    view = await mount(<Probe rows={[A, B]} options={{}} />);
    expect(entering(view.host)).toEqual([]);
    await view.rerender(<Probe rows={[A, B, C]} options={{}} />);
    expect(entering(view.host)).toEqual(["c"]);
    expect(rowWithKey(view.host, "c").className.split(" ")).toEqual([ROW_ENTER_CLASS, "host-c"]);
    await animationEnd(rowWithKey(view.host, "c"), "some-child-animation");
    expect(entering(view.host)).toEqual(["c"]);
    await animationEnd(rowWithKey(view.host, "c"), "eui-row-enter");
    expect(entering(view.host)).toEqual([]);
  });

  it("animationend 丢失时兜底计时摘类", async () => {
    vi.useFakeTimers();
    view = await mount(<Probe rows={[A]} options={{}} />);
    await view.rerender(<Probe rows={[A, B]} options={{}} />);
    expect(entering(view.host)).toEqual(["b"]);
    await act(async () => {
      vi.advanceTimersByTime(MOTION_PRESETS.default.enter.duration * 1000 + 60);
    });
    expect(entering(view.host)).toEqual([]);
  });
});

describe("行入场:不播的场景", () => {
  it("空表 → 首批数据不播;整页替换(无共同 key)不播", async () => {
    view = await mount(<Probe rows={[]} options={{}} />);
    await view.rerender(<Probe rows={[A, B]} options={{}} />);
    expect(entering(view.host)).toEqual([]);
    await view.rerender(<Probe rows={[C, D]} options={{}} />);
    expect(entering(view.host)).toEqual([]);
  });

  it("enter: false 不播;系统减少动态时也不播", async () => {
    view = await mount(<Probe rows={[A]} options={{ enter: false }} />);
    await view.rerender(<Probe rows={[A, B]} options={{ enter: false }} />);
    expect(entering(view.host)).toEqual([]);
    await view.unmount();

    installReducedMotion(true);
    view = await mount(<Probe rows={[A]} options={{}} />);
    await view.rerender(<Probe rows={[A, B]} options={{}} />);
    expect(entering(view.host)).toEqual([]);
  });
});

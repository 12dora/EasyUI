// @vitest-environment happy-dom
/**
 * 用户风险:审批 / 刷新后某行状态变了,用户找不到是哪一行;宿主为此拉 motion/react 手写闪烁。
 * `flash` 状态签名变了的那一行闪一次底色(播完或兜底计时摘类);新行、首批数据、未给 `flash`、
 * 动效 none / 系统减少动态都不闪。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy, MOTION_PRESETS } from "../motion-policy";
import { ROW_ENTER_CLASS, ROW_FLASH_CLASS } from "./row-motion";
import { animationEnd, keysWithClass, MotionProbe as Probe, rowWithKey, type MotionRow as Row } from "./row-motion-test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const statusOf = (row: Row) => row.status;
const FLASH = { flash: statusOf };

let view: MountedView | null = null;
beforeEach(() => installReducedMotion(false));
afterEach(async () => {
  vi.useRealTimers();
  await view?.unmount();
  view = null;
  installReducedMotion(false);
});

const flashing = (host: ParentNode) => keysWithClass(host, ROW_FLASH_CLASS);

describe("状态闪烁", () => {
  it("签名变了的行带类与时长变量,宿主类名保留,animationend 后摘掉;签名没变的行不闪", async () => {
    view = await mount(<Probe rows={[{ id: "a", status: "待审" }, { id: "b", status: "待审" }]} options={FLASH} />);
    expect(flashing(view.host)).toEqual([]);
    await view.rerender(<Probe rows={[{ id: "a", status: "已审" }, { id: "b", status: "待审" }]} options={FLASH} />);
    expect(flashing(view.host)).toEqual(["a"]);
    const row = rowWithKey(view.host, "a");
    expect(row.className.split(" ")).toEqual([ROW_FLASH_CLASS, "host-a"]);
    expect(row.style.getPropertyValue("--easy-motion-duration")).toBe(`${Math.round(MOTION_PRESETS.default.state.duration * 6000)}ms`);
    await animationEnd(row, "eui-row-flash");
    expect(flashing(view.host)).toEqual([]);
  });

  it("兜底计时摘类", async () => {
    vi.useFakeTimers();
    view = await mount(<Probe rows={[{ id: "a", status: "1" }]} options={FLASH} />);
    await view.rerender(<Probe rows={[{ id: "a", status: "2" }]} options={FLASH} />);
    expect(flashing(view.host)).toEqual(["a"]);
    await act(async () => {
      vi.advanceTimersByTime(MOTION_PRESETS.default.state.duration * 6000 + 60);
    });
    expect(flashing(view.host)).toEqual([]);
  });

  it("新增的行只入场不闪;未给 flash 不闪", async () => {
    view = await mount(<Probe rows={[{ id: "a", status: "1" }]} options={FLASH} />);
    await view.rerender(<Probe rows={[{ id: "a", status: "1" }, { id: "b", status: "1" }]} options={FLASH} />);
    expect(flashing(view.host)).toEqual([]);
    expect(keysWithClass(view.host, ROW_ENTER_CLASS)).toEqual(["b"]);
    await view.unmount();

    view = await mount(<Probe rows={[{ id: "a", status: "1" }]} options={{}} />);
    await view.rerender(<Probe rows={[{ id: "a", status: "2" }]} options={{}} />);
    expect(flashing(view.host)).toEqual([]);
  });

  it("MotionPolicy none 与系统减少动态时不闪", async () => {
    const framed = (status: string) => (
      <MotionPolicy level="none">
        <Probe rows={[{ id: "a", status }]} options={FLASH} />
      </MotionPolicy>
    );
    view = await mount(framed("1"));
    await view.rerender(framed("2"));
    expect(flashing(view.host)).toEqual([]);
    await view.unmount();

    installReducedMotion(true);
    view = await mount(<Probe rows={[{ id: "a", status: "1" }]} options={FLASH} />);
    await view.rerender(<Probe rows={[{ id: "a", status: "2" }]} options={FLASH} />);
    expect(flashing(view.host)).toEqual([]);
  });
});

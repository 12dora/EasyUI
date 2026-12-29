// @vitest-environment happy-dom
/**
 * 用户风险:上游很慢时(首次加载要十几秒),只有骨架转圈用户不知道要不要等。
 * DataRegion 的 slowHint 槽在加载 / 刷新超过阈值后才亮出宿主的提示,快速返回不打扰,
 * 加载结束立即消失。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { DataRegion, type DataRegionProps, type DataRegionState } from "./data-region";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LOADING: DataRegionState = { loading: true };
const READY: DataRegionState = { loading: false };
const REFRESHING: DataRegionState = { loading: false, refreshing: true };

function region(state: DataRegionState, overrides: Partial<Omit<DataRegionProps, "state" | "children">> = {}) {
  return (
    <DataRegion state={state} testId="region" skeletonDelayMs={0} {...overrides}>
      <p>内容</p>
    </DataRegion>
  );
}

let view: MountedView | null = null;
const hint = () => byTestId(view!.host, "region").querySelector<HTMLElement>("[data-part='data-region-slow-hint']");
const hintText = () => hint()?.textContent ?? "";
const advance = (ms: number) => act(async () => vi.advanceTimersByTime(ms));
const SLOW = <span>仍在加载,请稍候</span>;

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
});

describe("DataRegion slowHint", () => {
  it("默认 3 秒前没有提示,之后出现", async () => {
    vi.useFakeTimers();
    view = await mount(region(LOADING, { slowHint: SLOW }));
    await advance(2999);
    expect(hintText()).toBe("");
    await advance(1);
    expect(hintText()).toBe("仍在加载,请稍候");
  });

  it("live region 先空挂载,到点只填内容(读屏器才会播报)", async () => {
    vi.useFakeTimers();
    view = await mount(region(LOADING, { slowHint: SLOW }));
    const before = hint();
    expect(before?.getAttribute("role")).toBe("status");
    expect(before?.childElementCount).toBe(0);
    await advance(3000);
    expect(hint()).toBe(before);
  });

  it("slowHintAfterMs 可调", async () => {
    vi.useFakeTimers();
    view = await mount(region(LOADING, { slowHint: SLOW, slowHintAfterMs: 500 }));
    await advance(499);
    expect(hintText()).toBe("");
    await advance(1);
    expect(hintText()).not.toBe("");
  });

  it("加载结束立即消失", async () => {
    vi.useFakeTimers();
    view = await mount(region(LOADING, { slowHint: SLOW }));
    await advance(3000);
    expect(hintText()).not.toBe("");
    await view.rerender(region(READY, { slowHint: SLOW }));
    expect(hintText()).toBe("");
  });

  it("有内容的刷新超过阈值也提示", async () => {
    vi.useFakeTimers();
    view = await mount(region(REFRESHING, { slowHint: SLOW, slowHintAfterMs: 1000 }));
    await advance(1000);
    expect(hintText()).not.toBe("");
  });

  it("不传 slowHint 就不渲染", async () => {
    vi.useFakeTimers();
    view = await mount(region(LOADING));
    await advance(10000);
    expect(hint()).toBeNull();
  });

  it("就绪状态永远没有提示", async () => {
    vi.useFakeTimers();
    view = await mount(region(READY, { slowHint: SLOW }));
    await advance(10000);
    expect(hintText()).toBe("");
  });
});

// @vitest-environment happy-dom
/**
 * 用户风险:缓存命中 / 很快返回的首次加载也先闪一下转圈遮罩;延迟取 skeletonDelayMs,宿主自带的 delay 不被覆盖。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { SkeletonDelayProvider } from "../primitives/skeleton-delay";
import { DataTableShell } from "./data-table-shell";
import { withSpinDelay } from "./data-table-refresh";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
}

const columns = [{ title: "Name", dataIndex: "id", key: "id" }];
let view: MountedView | null = null;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
});

function spinning(host: HTMLElement): boolean {
  return host.querySelector(".ant-spin-spinning") !== null;
}

async function advance(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}

function table(loading: boolean | { spinning: boolean; delay: number }) {
  return <DataTableShell<Row> columns={columns} dataSource={[]} rowKey={(r) => r.id} loading={loading} testId="t" />;
}

/** antd 缺省空态是否对用户可见(被 invisible / aria-hidden 包住算不可见)。 */
function emptyVisible(host: HTMLElement): boolean {
  const empty = host.querySelector(".ant-empty");
  return empty !== null && empty.closest(".invisible") === null;
}

describe("DataTableShell 首次加载遮罩延迟", () => {
  it("无行加载:延迟内不显示遮罩,到期后显示", async () => {
    view = await mount(<SkeletonDelayProvider delayMs={200}>{table(true)}</SkeletonDelayProvider>);
    expect(spinning(view.host)).toBe(false);
    await advance(150);
    expect(spinning(view.host)).toBe(false);
    await advance(100);
    expect(spinning(view.host)).toBe(true);
  });

  it("缺省空态:遮罩出现前后都不可见,加载结束且仍无行时才显示", async () => {
    view = await mount(<SkeletonDelayProvider delayMs={200}>{table(true)}</SkeletonDelayProvider>);
    expect(emptyVisible(view.host)).toBe(false);
    await advance(250);
    expect(spinning(view.host)).toBe(true);
    expect(emptyVisible(view.host)).toBe(false);
    await view.rerender(<SkeletonDelayProvider delayMs={200}>{table(false)}</SkeletonDelayProvider>);
    await advance(400);
    expect(emptyVisible(view.host)).toBe(true);
  });

  it("延迟内加载完成:从不出现遮罩", async () => {
    view = await mount(<SkeletonDelayProvider delayMs={200}>{table(true)}</SkeletonDelayProvider>);
    await view.rerender(<SkeletonDelayProvider delayMs={200}>{table(false)}</SkeletonDelayProvider>);
    await advance(400);
    expect(spinning(view.host)).toBe(false);
  });

  it("宿主给了 SpinProps.delay:沿用宿主的值", () => {
    expect(withSpinDelay({ spinning: true, delay: 50 }, 200)).toEqual({ spinning: true, delay: 50 });
    expect(withSpinDelay({ spinning: true }, 200)).toEqual({ spinning: true, delay: 200 });
    expect(withSpinDelay(true, 200)).toEqual({ spinning: true, delay: 200 });
    expect(withSpinDelay(false, 200)).toBe(false);
    expect(withSpinDelay(true, 0)).toBe(true);
  });
});

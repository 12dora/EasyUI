// @vitest-environment happy-dom
/**
 * 用户风险:行悬停预取没有停留门槛,鼠标划过一整页或键盘 Tab 穿过整张表时,每一行各发一次请求;
 * 或 `onRow` 每次渲染换引用,整张表被迫重新协调。核对:停留满才预取、划过 / 失焦取消、引用稳定、卸载清计时器。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ROW_PREFETCH_DWELL_MS, useRowPrefetch } from "./index";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Prefetch = ((row: string) => void) | undefined;
type OnRow = ReturnType<typeof useRowPrefetch<string>>;

let view: MountedView | null = null;
const rowHandlers: OnRow[] = [];

function Probe({ prefetch }: { prefetch: Prefetch }) {
  const onRow = useRowPrefetch<string>(prefetch);
  rowHandlers.push(onRow);
  return null;
}

function currentOnRow(): NonNullable<OnRow> {
  const onRow = rowHandlers[rowHandlers.length - 1];
  if (!onRow) throw new Error("onRow 应存在");
  return onRow;
}

const advance = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));

/** 行属性里的处理函数都不读事件对象。 */
const NO_EVENT = undefined as never;

beforeEach(() => {
  vi.useFakeTimers();
  rowHandlers.length = 0;
});
afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
});

describe("useRowPrefetch", () => {
  it("停留满时长才预取:划过(离开 / 进入别的行)取消,聚焦同样按停留", async () => {
    const prefetch = vi.fn();
    view = await mount(<Probe prefetch={prefetch} />);
    const onRow = currentOnRow();

    onRow("a").onMouseEnter?.(NO_EVENT);
    await advance(ROW_PREFETCH_DWELL_MS - 10);
    onRow("b").onMouseEnter?.(NO_EVENT);
    await advance(ROW_PREFETCH_DWELL_MS - 10);
    onRow("c").onMouseEnter?.(NO_EVENT);
    onRow("c").onMouseLeave?.(NO_EVENT);
    await advance(ROW_PREFETCH_DWELL_MS * 2);
    expect(prefetch).not.toHaveBeenCalled();

    onRow("d").onMouseEnter?.(NO_EVENT);
    await advance(ROW_PREFETCH_DWELL_MS);
    expect(prefetch).toHaveBeenCalledTimes(1);
    expect(prefetch).toHaveBeenLastCalledWith("d");

    onRow("e").onFocus?.(NO_EVENT);
    onRow("e").onBlur?.(NO_EVENT);
    await advance(ROW_PREFETCH_DWELL_MS * 2);
    expect(prefetch).toHaveBeenCalledTimes(1);

    onRow("f").onFocus?.(NO_EVENT);
    await advance(ROW_PREFETCH_DWELL_MS);
    expect(prefetch).toHaveBeenCalledTimes(2);
    expect(prefetch).toHaveBeenLastCalledWith("f");
  });

  it("onRow 引用随 prefetch 稳定;换了 prefetch 才换引用", async () => {
    const prefetch = vi.fn();
    view = await mount(<Probe prefetch={prefetch} />);
    const first = currentOnRow();
    await view.rerender(<Probe prefetch={prefetch} />);
    expect(currentOnRow()).toBe(first);
    await view.rerender(<Probe prefetch={vi.fn()} />);
    expect(currentOnRow()).not.toBe(first);
  });

  it("没有 prefetch 时返回 undefined;卸载清掉待定计时器", async () => {
    const prefetch = vi.fn();
    view = await mount(<Probe prefetch={prefetch} />);
    currentOnRow()("a").onMouseEnter?.(NO_EVENT);
    await view.unmount();
    view = null;
    await act(async () => void vi.advanceTimersByTime(ROW_PREFETCH_DWELL_MS * 2));
    expect(prefetch).not.toHaveBeenCalled();

    rowHandlers.length = 0;
    view = await mount(<Probe prefetch={undefined} />);
    expect(rowHandlers[rowHandlers.length - 1]).toBeUndefined();
  });

  it("停留途中 prefetch 变化(换函数或变为 undefined)取消待定预取", async () => {
    const first = vi.fn();
    view = await mount(<Probe prefetch={first} />);
    currentOnRow()("a").onMouseEnter?.(NO_EVENT);
    await view.rerender(<Probe prefetch={undefined} />);
    await advance(ROW_PREFETCH_DWELL_MS * 2);
    expect(first).not.toHaveBeenCalled();

    const second = vi.fn();
    await view.rerender(<Probe prefetch={second} />);
    currentOnRow()("b").onMouseEnter?.(NO_EVENT);
    await view.rerender(<Probe prefetch={vi.fn()} />);
    await advance(ROW_PREFETCH_DWELL_MS * 2);
    expect(second).not.toHaveBeenCalled();
  });
});

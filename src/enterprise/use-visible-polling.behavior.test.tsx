// @vitest-environment happy-dom
/**
 * 用户风险:后台标签页仍每分钟打一次上游健康检查;切回前台要等下一个周期才看到最新状态。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "./behavior-test-utils";
import { useVisiblePolling } from "./use-visible-polling";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

function Probe({ tick, enabled = true }: { tick: () => void; enabled?: boolean }) {
  useVisiblePolling(tick, 1000, enabled);
  return null;
}

function setHidden(hidden: boolean): void {
  Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  Object.defineProperty(document, "hidden", { configurable: true, value: false });
  vi.useFakeTimers();
});

afterEach(async () => {
  vi.useRealTimers();
  await view?.unmount();
  view = null;
});

describe("useVisiblePolling", () => {
  it("ticks on the interval while visible", async () => {
    const tick = vi.fn();
    view = await mount(<Probe tick={tick} />);
    await act(async () => { vi.advanceTimersByTime(3000); });
    expect(tick).toHaveBeenCalledTimes(3);
  });

  it("stops while hidden and refreshes immediately when visible again", async () => {
    const tick = vi.fn();
    view = await mount(<Probe tick={tick} />);
    act(() => setHidden(true));
    await act(async () => { vi.advanceTimersByTime(5000); });
    expect(tick).not.toHaveBeenCalled();
    act(() => setHidden(false));
    expect(tick).toHaveBeenCalledTimes(1);
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(tick).toHaveBeenCalledTimes(2);
  });

  it("does not start while mounted hidden and does nothing when disabled", async () => {
    const tick = vi.fn();
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    view = await mount(<Probe tick={tick} />);
    await act(async () => { vi.advanceTimersByTime(3000); });
    expect(tick).not.toHaveBeenCalled();
    await view.rerender(<Probe tick={tick} enabled={false} />);
    act(() => setHidden(false));
    expect(tick).not.toHaveBeenCalled();
  });
});

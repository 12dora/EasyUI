// @vitest-environment happy-dom
/**
 * 用户风险:自带图表库的宿主(recharts)靠这个值决定是否播入场动画。
 * 每次刷新数据都重播会让图表反复「长高」晃眼;减少动态效果 / 关动效策略下却仍在播,则违背系统设置。
 */
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CHART_ANIMATION } from "../chart-theme";
import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionEntryScope, MotionPolicy } from "../motion-policy";
import { useChartMountAnimation } from "./use-chart-mount-animation";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
const SETTLE_MS = CHART_ANIMATION.durationMs + 50;
let view: MountedView | null = null;

function Probe({ ready, id = "probe", motion }: { ready: boolean; id?: string; motion?: "none" }) {
  const active = useChartMountAnimation(ready, motion);
  return <span data-test-id={id}>{String(active)}</span>;
}

function read(id = "probe"): string {
  return document.body.querySelector(`[data-test-id='${id}']`)?.textContent ?? "";
}

async function advance(ms: number): Promise<void> {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}

async function show(node: ReactNode): Promise<void> {
  view = await mount(node);
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
  if (originalMatchMedia) Object.defineProperty(window, "matchMedia", originalMatchMedia);
  else delete (window as unknown as { matchMedia?: unknown }).matchMedia;
});

describe("useChartMountAnimation", () => {
  it("数据未到(ready=false)时保持开启,不会提前计时关掉", async () => {
    await show(<Probe ready={false} />);
    expect(read()).toBe("true");
    await advance(SETTLE_MS * 4);
    expect(read()).toBe("true");
  });

  it("ready 后等一个入场动画时长再关,且关掉后刷新数据不再重播", async () => {
    await show(<Probe ready={false} />);
    await view?.rerender(<Probe ready />);
    expect(read()).toBe("true");
    await advance(SETTLE_MS - 1);
    expect(read()).toBe("true");
    await advance(1);
    expect(read()).toBe("false");

    await view?.rerender(<Probe ready={false} />);
    await view?.rerender(<Probe ready />);
    expect(read()).toBe("false");
    await advance(SETTLE_MS * 2);
    expect(read()).toBe("false");
  });

  it("各调用实例各记各的一次,互不影响", async () => {
    await show(
      <>
        <Probe ready id="a" />
        <Probe ready={false} id="b" />
      </>,
    );
    await advance(SETTLE_MS);
    expect(read("a")).toBe("false");
    expect(read("b")).toBe("true");
  });

  it("系统减少动态效果时恒为 false", async () => {
    installReducedMotion(true);
    await show(<Probe ready={false} />);
    expect(read()).toBe("false");
    await view?.rerender(<Probe ready />);
    expect(read()).toBe("false");
  });

  it('MotionPolicy level="none" 时恒为 false', async () => {
    await show(
      <MotionPolicy level="none">
        <Probe ready={false} />
      </MotionPolicy>,
    );
    expect(read()).toBe("false");
  });

  it('第二个参数 motion="none" 时恒为 false', async () => {
    await show(<Probe ready motion="none" />);
    expect(read()).toBe("false");
  });

  it("MotionPolicy 其它级别照常播放一次", async () => {
    await show(
      <MotionPolicy level="subtle">
        <Probe ready />
      </MotionPolicy>,
    );
    expect(read()).toBe("true");
    await advance(SETTLE_MS);
    expect(read()).toBe("false");
  });
});

describe("useChartMountAnimation · 入场作用域", () => {
  it("MotionEntryScope entry={false} 之下恒为 false(同分区切页签重挂不再长高);作用域开着照常为 true", async () => {
    await show(
      <>
        <MotionEntryScope entry={false}>
          <Probe ready id="off" />
        </MotionEntryScope>
        <MotionEntryScope entry>
          <Probe ready id="on" />
        </MotionEntryScope>
      </>,
    );
    expect(read("off")).toBe("false");
    expect(read("on")).toBe("true");
  });
});

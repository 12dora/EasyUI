// @vitest-environment happy-dom
/**
 * 用户风险:「过一会儿才出现」的提示(骨架 / Spin / 仍在加载)若在快速返回时闪一下,
 * 或在加载结束后残留,都会让界面显得不稳。钩子必须只在 active 持续超过阈值后才为真,
 * 且 active 一旦翻假立即复位。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { DELAYED_FLAG_DEFAULT_MS, useDelayedFlag } from "./use-delayed-flag";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Probe({ active, delayMs }: { active: boolean; delayMs?: number }) {
  const shown = useDelayedFlag(active, delayMs);
  return <div data-test-id="flag" data-shown={String(shown)} />;
}

let view: MountedView | null = null;
const shown = () => view!.host.querySelector("[data-test-id='flag']")?.getAttribute("data-shown");
const advance = (ms: number) => act(async () => vi.advanceTimersByTime(ms));

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
});

describe("useDelayedFlag", () => {
  it("active 为假时一直是 false", async () => {
    vi.useFakeTimers();
    view = await mount(<Probe active={false} delayMs={100} />);
    await advance(1000);
    expect(shown()).toBe("false");
  });

  it("active 为真,过了延迟才变 true", async () => {
    vi.useFakeTimers();
    view = await mount(<Probe active delayMs={100} />);
    expect(shown()).toBe("false");
    await advance(99);
    expect(shown()).toBe("false");
    await advance(1);
    expect(shown()).toBe("true");
  });

  it("缺省延迟是 DELAYED_FLAG_DEFAULT_MS(200)", async () => {
    vi.useFakeTimers();
    expect(DELAYED_FLAG_DEFAULT_MS).toBe(200);
    view = await mount(<Probe active />);
    await advance(DELAYED_FLAG_DEFAULT_MS - 1);
    expect(shown()).toBe("false");
    await advance(1);
    expect(shown()).toBe("true");
  });

  it("active 翻假立即复位,再翻真重新计时", async () => {
    vi.useFakeTimers();
    view = await mount(<Probe active delayMs={100} />);
    await advance(100);
    expect(shown()).toBe("true");

    await view.rerender(<Probe active={false} delayMs={100} />);
    expect(shown()).toBe("false");

    await view.rerender(<Probe active delayMs={100} />);
    expect(shown()).toBe("false");
    await advance(99);
    expect(shown()).toBe("false");
    await advance(1);
    expect(shown()).toBe("true");
  });

  it("未到点就翻假:不会在稍后冒出来", async () => {
    vi.useFakeTimers();
    view = await mount(<Probe active delayMs={100} />);
    await advance(60);
    await view.rerender(<Probe active={false} delayMs={100} />);
    await advance(500);
    expect(shown()).toBe("false");
  });

  it("delayMs <= 0:active 为真时同一渲染立即 true", async () => {
    view = await mount(<Probe active delayMs={0} />);
    expect(shown()).toBe("true");
    await view.rerender(<Probe active={false} delayMs={0} />);
    expect(shown()).toBe("false");
  });
});

// @vitest-environment happy-dom
/**
 * 用户风险:候选人搜索每敲一个字打一次接口(没去抖),或去抖值卡在中间某个字(只交出了第一次)。
 * 核对:首帧即当前值;停止变化 300ms 后才交出最后一次;中途变回生效值撤掉待生效更新;delay ≤ 0 同步。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { SEARCH_INPUT_DEBOUNCE_MS, useDebouncedValue } from "./index";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
const seen: string[] = [];

function Probe({ value, delay }: { value: string; delay?: number }) {
  const debounced = useDebouncedValue(value, delay);
  seen.push(debounced);
  return <span data-test-id="out">{debounced}</span>;
}

const out = () => view!.host.querySelector("[data-test-id='out']")?.textContent;
const advance = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  seen.length = 0;
});
afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
});

describe("useDebouncedValue", () => {
  it("缺省 SEARCH_INPUT_DEBOUNCE_MS:首帧即当前值,连续输入只交出最后一次", async () => {
    view = await mount(<Probe value="" />);
    expect(out()).toBe("");
    await view.rerender(<Probe value="张" />);
    await advance(SEARCH_INPUT_DEBOUNCE_MS - 50);
    await view.rerender(<Probe value="张三" />);
    await advance(SEARCH_INPUT_DEBOUNCE_MS - 1);
    expect(out()).toBe("");
    await advance(1);
    expect(out()).toBe("张三");
    expect(seen).not.toContain("张");
  });

  it("变回已生效的值:撤掉待生效的更新", async () => {
    view = await mount(<Probe value="a" delay={200} />);
    await view.rerender(<Probe value="ab" delay={200} />);
    await advance(100);
    await view.rerender(<Probe value="a" delay={200} />);
    await advance(500);
    expect(out()).toBe("a");
    expect(seen).not.toContain("ab");
  });

  it("delay ≤ 0:与输入同步", async () => {
    view = await mount(<Probe value="x" delay={0} />);
    await view.rerender(<Probe value="xy" delay={0} />);
    expect(out()).toBe("xy");
  });

  it("delay 从 0 改成 > 0:沿用当前值,不回退到同步模式之前的旧值", async () => {
    view = await mount(<Probe value="a" delay={300} />);
    await view.rerender(<Probe value="ab" delay={0} />);
    await view.rerender(<Probe value="abc" delay={0} />);
    expect(out()).toBe("abc");
    seen.length = 0;
    await view.rerender(<Probe value="abc" delay={300} />);
    expect(out()).toBe("abc");
    expect(seen).not.toContain("a");
    await advance(400);
    expect(out()).toBe("abc");
  });
});

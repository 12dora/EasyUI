// @vitest-environment happy-dom
/**
 * 用户风险:轮询叠出重叠请求、后台标签页白白打接口、回到前台画着很旧的数据,
 * 或一次网络抖动把画面上的数据清空 / 闪成加载态。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { controlled, show, state, teardown, unmountProbe, type Call } from "./use-async-data.test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const POLL = 1000;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(async () => {
  await teardown();
  vi.useRealTimers();
  Reflect.deleteProperty(document, "visibilityState");
});

async function advance(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

async function settleCall(call: Call | undefined, value: string): Promise<void> {
  await act(async () => {
    call?.resolve(value);
    await vi.advanceTimersByTimeAsync(0);
  });
}

async function failCall(call: Call | undefined, cause: unknown): Promise<void> {
  await act(async () => {
    call?.reject(cause);
    await vi.advanceTimersByTimeAsync(0);
  });
}

async function setVisibility(value: "visible" | "hidden"): Promise<void> {
  Object.defineProperty(document, "visibilityState", { configurable: true, value });
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(0);
  });
}

async function focusWindow(): Promise<void> {
  await act(async () => {
    window.dispatchEvent(new Event("focus"));
    await vi.advanceTimersByTimeAsync(0);
  });
}

describe("useAsyncData 轮询", () => {
  it("每个周期静默重取:保留数据,不亮 loading / refreshing", async () => {
    const source = controlled();
    await show({ load: source.load, options: { pollMs: POLL } });
    await settleCall(source.calls[0], "A");
    await advance(POLL);
    expect(source.calls).toHaveLength(2);
    expect(state()).toMatchObject({ data: "A", loading: false, refreshing: false });
    await settleCall(source.calls[1], "B");
    expect(state()).toMatchObject({ data: "B", error: false });
  });

  it("上一次请求还在途就跳过这一拍,请求不重叠", async () => {
    const source = controlled();
    await show({ load: source.load, options: { pollMs: POLL } });
    await advance(POLL * 3);
    expect(source.calls).toHaveLength(1);
    await settleCall(source.calls[0], "A");
    await advance(POLL);
    expect(source.calls).toHaveLength(2);
  });

  it("每次轮询是独立的请求(各带自己的 signal),卸载时中止在途的那一次", async () => {
    const source = controlled();
    await show({ load: source.load, options: { pollMs: POLL } });
    await settleCall(source.calls[0], "A");
    await advance(POLL);
    expect(source.calls[1]?.signal).not.toBe(source.calls[0]?.signal);
    await unmountProbe();
    expect(source.calls[1]?.signal.aborted).toBe(true);
    await advance(POLL * 3);
    expect(source.calls).toHaveLength(2);
  });

  it("轮询失败保留数据只亮 error(没给 key 也一样),下一次成功后恢复", async () => {
    const source = controlled();
    await show({ load: source.load, options: { pollMs: POLL } });
    await settleCall(source.calls[0], "A");
    await advance(POLL);
    await failCall(source.calls[1], { status: 503 });
    expect(state()).toMatchObject({ data: "A", error: true, loading: false });
    await advance(POLL);
    await settleCall(source.calls[2], "B");
    expect(state()).toMatchObject({ data: "B", error: false });
  });

  it("被撤销(默认 401/403/404)的轮询清掉数据", async () => {
    const source = controlled();
    await show({ load: source.load, options: { pollMs: POLL } });
    await settleCall(source.calls[0], "A");
    await advance(POLL);
    await failCall(source.calls[1], { status: 403 });
    expect(state()).toMatchObject({ data: null, error: true });
  });

  it("首次加载失败后轮询继续重试,成功即恢复", async () => {
    const source = controlled();
    await show({ load: source.load, options: { pollMs: POLL } });
    await failCall(source.calls[0], { status: 500 });
    await advance(POLL);
    await settleCall(source.calls[1], "A");
    expect(state()).toMatchObject({ data: "A", error: false });
  });

  it("enabled 为 false 不轮询", async () => {
    const source = controlled();
    await show({ load: source.load, enabled: false, options: { pollMs: POLL } });
    await advance(POLL * 3);
    expect(source.calls).toHaveLength(0);
  });

  it("开 → 关后停止轮询,画面停在最后一帧", async () => {
    const source = controlled();
    await show({ load: source.load, options: { pollMs: POLL } });
    await settleCall(source.calls[0], "A");
    await show({ load: source.load, enabled: false, options: { pollMs: POLL } });
    await advance(POLL * 3);
    expect(source.calls).toHaveLength(1);
    expect(state()).toMatchObject({ data: "A", loading: false, refreshing: false });
  });

  it("pollMs 非正数 / 非数字视为不轮询", async () => {
    const source = controlled();
    await show({ load: source.load, options: { pollMs: 0 } });
    await settleCall(source.calls[0], "A");
    await advance(POLL * 3);
    expect(source.calls).toHaveLength(1);
  });
});

describe("useAsyncData 后台暂停与前台恢复", () => {
  it("页面在后台时暂停轮询", async () => {
    const source = controlled();
    await show({ load: source.load, options: { pollMs: POLL } });
    await settleCall(source.calls[0], "A");
    await setVisibility("hidden");
    await advance(POLL * 5);
    expect(source.calls).toHaveLength(1);
  });

  it("回到前台:已过期立即补取并重新计时", async () => {
    const source = controlled();
    await show({ load: source.load, options: { pollMs: POLL } });
    await settleCall(source.calls[0], "A");
    await setVisibility("hidden");
    await advance(POLL * 5);
    await setVisibility("visible");
    expect(source.calls).toHaveLength(2);
    expect(state()).toMatchObject({ data: "A", loading: false, refreshing: false });
    await settleCall(source.calls[1], "B");
    await advance(POLL - 1);
    expect(source.calls).toHaveLength(2);
    await advance(1);
    expect(source.calls).toHaveLength(3);
  });

  it("回到前台时数据还新鲜就不重取", async () => {
    const source = controlled();
    await show({ load: source.load, options: { pollMs: POLL } });
    await settleCall(source.calls[0], "A");
    await advance(POLL / 4);
    await setVisibility("hidden");
    await setVisibility("visible");
    expect(source.calls).toHaveLength(1);
  });

  it("后台时已有请求在途,回到前台不再叠加", async () => {
    const source = controlled();
    await show({ load: source.load, options: { pollMs: POLL } });
    await settleCall(source.calls[0], "A");
    await advance(POLL);
    await setVisibility("hidden");
    await advance(POLL * 3);
    await setVisibility("visible");
    expect(source.calls).toHaveLength(2);
  });

  it("pauseWhenHidden 为 false 时后台照常轮询", async () => {
    const source = controlled();
    await show({ load: source.load, options: { pollMs: POLL, pauseWhenHidden: false } });
    await settleCall(source.calls[0], "A");
    await setVisibility("hidden");
    await advance(POLL);
    expect(source.calls).toHaveLength(2);
  });

  it("挂载时页面已在后台:不轮询,回前台才补取", async () => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    const source = controlled();
    await show({ load: source.load, options: { pollMs: POLL, staleAfterMs: 0 } });
    expect(source.calls).toHaveLength(1);
    await settleCall(source.calls[0], "A");
    await advance(POLL * 3);
    expect(source.calls).toHaveLength(1);
    await setVisibility("visible");
    expect(source.calls).toHaveLength(2);
  });
});

describe("useAsyncData refetchOnFocus", () => {
  it("默认不因聚焦重取", async () => {
    const source = controlled();
    await show({ load: source.load });
    await settleCall(source.calls[0], "A");
    await focusWindow();
    await setVisibility("hidden");
    await setVisibility("visible");
    expect(source.calls).toHaveLength(1);
  });

  it("开启后聚焦静默重取,保留数据", async () => {
    const source = controlled();
    await show({ load: source.load, options: { refetchOnFocus: true } });
    await settleCall(source.calls[0], "A");
    await focusWindow();
    expect(source.calls).toHaveLength(2);
    expect(state()).toMatchObject({ data: "A", loading: false, refreshing: false });
  });

  it("staleAfterMs 之内聚焦不重取,过期后才取", async () => {
    const source = controlled();
    await show({ load: source.load, options: { refetchOnFocus: true, staleAfterMs: 5000 } });
    await settleCall(source.calls[0], "A");
    await advance(1000);
    await focusWindow();
    expect(source.calls).toHaveLength(1);
    await advance(4000);
    await focusWindow();
    expect(source.calls).toHaveLength(2);
  });

  it("聚焦时请求还在途不叠加;卸载后不再响应聚焦", async () => {
    const source = controlled();
    await show({ load: source.load, options: { refetchOnFocus: true } });
    await focusWindow();
    expect(source.calls).toHaveLength(1);
    await unmountProbe();
    await focusWindow();
    expect(source.calls).toHaveLength(1);
  });
});

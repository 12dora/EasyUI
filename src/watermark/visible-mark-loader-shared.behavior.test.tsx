// @vitest-environment happy-dom
/**
 * 用户风险:一个页面挂着多处明水印(外壳 + 打印纸面)时,分包取不到会被每处各自重试,请求成倍叠加;
 * 某处晚挂上又另起一轮。全部实例应共用一次在途导入与一轮退避重试。
 */
import { act, type ComponentType } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import type { VisibleMarkProps } from "./visible-mark";
import { createVisibleMarkLoader, VISIBLE_MARK_RETRY_DELAYS_MS } from "./visible-mark-loader";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Loader = ReturnType<typeof createVisibleMarkLoader>;

const Stub: ComponentType<VisibleMarkProps> = () => <span data-test-id="mark-stub" />;

let calls = 0;
let fail = true;
let loader: Loader;
let view: MountedView | null = null;

function Probe({ id, onFailed }: { id: string; onFailed: (cause: unknown) => void }) {
  const { component, failed } = loader.useVisibleMark(onFailed);
  return <span data-test-id={id} data-state={component ? "ready" : failed ? "failed" : "loading"} />;
}

function state(id: string): string | null {
  return document.querySelector(`[data-test-id='${id}']`)?.getAttribute("data-state") ?? null;
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(() => {
  calls = 0;
  fail = true;
  loader = createVisibleMarkLoader(() => {
    calls += 1;
    return fail ? Promise.reject(new Error("ChunkLoadError")) : Promise.resolve({ VisibleMark: Stub });
  });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
});

describe("明水印分包:多个实例共用一轮加载", () => {
  it("同时挂载与重试期间晚挂上的实例都并入同一轮:导入次数与单个实例相同,用尽后各报一次", async () => {
    const first = vi.fn();
    const second = vi.fn();
    view = await mount(<><Probe id="a" onFailed={first} /><Probe id="b" onFailed={second} /></>);
    await advance(0);
    expect(calls).toBe(1);
    await advance(VISIBLE_MARK_RETRY_DELAYS_MS[0]! - 500);
    await view.rerender(<><Probe id="a" onFailed={first} /><Probe id="b" onFailed={second} /><Probe id="c" onFailed={vi.fn()} /></>);
    await advance(0);
    expect(calls).toBe(1);
    for (const delay of [500, ...VISIBLE_MARK_RETRY_DELAYS_MS.slice(1)]) await advance(delay);
    expect(calls).toBe(VISIBLE_MARK_RETRY_DELAYS_MS.length + 1);
    expect([state("a"), state("b"), state("c")]).toEqual(["failed", "failed", "failed"]);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
    await advance(60_000);
    expect(calls).toBe(VISIBLE_MARK_RETRY_DELAYS_MS.length + 1);
  });

  it("一轮里恢复网络:下一次重试只导入一次,全部实例同时揭示", async () => {
    view = await mount(<><Probe id="a" onFailed={vi.fn()} /><Probe id="b" onFailed={vi.fn()} /></>);
    await advance(0);
    fail = false;
    await advance(VISIBLE_MARK_RETRY_DELAYS_MS[0]!);
    expect(calls).toBe(2);
    expect([state("a"), state("b")]).toEqual(["ready", "ready"]);
  });

  it("全部实例卸载即取消这一轮:不再按退避导入", async () => {
    view = await mount(<><Probe id="a" onFailed={vi.fn()} /><Probe id="b" onFailed={vi.fn()} /></>);
    await advance(0);
    await view.unmount();
    view = null;
    await advance(60_000);
    expect(calls).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});

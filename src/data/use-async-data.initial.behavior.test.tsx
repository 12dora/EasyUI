// @vitest-environment happy-dom
/**
 * 用户风险:服务端 / 路由预取已经拿到的数据在首帧闪回加载态、水合与服务端标记不一致、
 * 新鲜的首屏数据被白白重取,或首屏数据的静默复查失败把画面清空。
 */
import { act } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount } from "../enterprise/behavior-test-utils";
import { useAsyncData } from "./use-async-data";
import { controlled, flush, rejectCall, resolveCall, show, state, teardown } from "./use-async-data.test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(async () => {
  await teardown();
  vi.useRealTimers();
});

describe("useAsyncData initialData", () => {
  it("首帧就绪:有数据、不 loading;挂载后静默复查一次并替换", async () => {
    const source = controlled();
    await show({ load: source.load, options: { initialData: "SSR" } });
    expect(state()).toMatchObject({ data: "SSR", loading: false, refreshing: false, error: false });
    expect(source.calls).toHaveLength(1);
    await resolveCall(source.calls[0], "FRESH");
    expect(state()).toMatchObject({ data: "FRESH", loading: false });
  });

  it("静默复查失败保留首屏数据(没给 key 也一样),只亮 error", async () => {
    const source = controlled();
    await show({ load: source.load, options: { initialData: "SSR" } });
    await rejectCall(source.calls[0], { status: 503 });
    expect(state()).toMatchObject({ data: "SSR", error: true, loading: false });
  });

  it("复查被判定为撤销(401/403/404)时清掉首屏数据", async () => {
    const source = controlled();
    await show({ load: source.load, options: { initialData: "SSR", key: "/t/initial-revoked" } });
    await rejectCall(source.calls[0], { status: 401 });
    expect(state()).toMatchObject({ data: null, error: true });
  });

  it("initialDataAt 在 staleAfterMs 之内:首屏数据新鲜,不重取", async () => {
    const source = controlled();
    await show({ load: source.load, options: { initialData: "SSR", initialDataAt: Date.now() - 1000, staleAfterMs: 5000 } });
    expect(state()).toMatchObject({ data: "SSR", loading: false });
    expect(source.calls).toHaveLength(0);
  });

  it("initialDataAt 已过 staleAfterMs 或没给:挂载就复查", async () => {
    const stale = controlled();
    await show({ load: stale.load, options: { initialData: "SSR", initialDataAt: Date.now() - 9000, staleAfterMs: 5000 } });
    expect(stale.calls).toHaveLength(1);
    await teardown();
    const unknown = controlled();
    await show({ load: unknown.load, options: { initialData: "SSR", staleAfterMs: 5000 } });
    expect(unknown.calls).toHaveLength(1);
  });

  it("新鲜的首屏数据配合 pollMs:到点才取第一次", async () => {
    vi.useFakeTimers();
    const source = controlled();
    await show({ load: source.load, options: { initialData: "SSR", initialDataAt: Date.now(), pollMs: 1000 } });
    expect(source.calls).toHaveLength(0);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(source.calls).toHaveLength(1);
    expect(state()).toMatchObject({ data: "SSR", loading: false, refreshing: false });
  });

  it("reload() 在新鲜的首屏数据上照常重取", async () => {
    const source = controlled();
    await show({ load: source.load, options: { initialData: "SSR", initialDataAt: Date.now(), staleAfterMs: 60_000 } });
    expect(source.calls).toHaveLength(0);
    await flush(() => state().reload());
    expect(source.calls).toHaveLength(1);
    expect(state()).toMatchObject({ data: "SSR", refreshing: true });
  });

  it("enabled 为 false 时不画首屏数据(权限没放行不能先露数据)", async () => {
    const source = controlled();
    await show({ load: source.load, enabled: false, options: { initialData: "SSR" } });
    expect(state()).toMatchObject({ data: null, loading: false });
    expect(source.calls).toHaveLength(0);
  });

  it("服务端渲染直接输出首屏数据(与水合首帧一致)", () => {
    function Probe() {
      const result = useAsyncData(() => new Promise<string>(() => undefined), true, { key: "/t/initial-ssr", initialData: "SSR" });
      return <div data-loading={String(result.loading)}>{result.data}</div>;
    }
    expect(renderToString(<Probe />)).toContain('data-loading="false">SSR');
  });
});

describe("useAsyncData 类型化错误", () => {
  it("failure 与 isRevoked 参数按第二个泛型收窄", async () => {
    interface ApiError {
      code: string;
    }
    const seen: string[] = [];
    function Probe() {
      const result = useAsyncData<string, ApiError>(() => Promise.reject(Object.assign(new Error("gone"), { code: "GONE" })), true, {
        key: "/t/typed-error",
        isRevoked: (failure) => failure.code === "GONE",
      });
      seen.push(result.failure?.code ?? "none");
      return null;
    }
    const view = await mount(<Probe />);
    await flush(() => undefined);
    await view.unmount();
    expect(seen).toContain("GONE");
  });
});

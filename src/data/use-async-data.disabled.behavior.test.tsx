// @vitest-environment happy-dom
/**
 * 用户风险:弹窗 / 抽屉以 `open` 作门禁,关闭动画期间内容塌成空态(成功选取后闪出「没有可归集的明细」);
 * 反过来,重新打开时把停用前那一帧当成新数据,或停用期间换了键把 A 的数据当成 B 的;登出后关着的弹窗仍留着上一个人的数据。
 */
import { afterEach, describe, expect, it } from "vitest";

import { clearAsyncDataCache, invalidateAsyncData, replaceAsyncData } from "./async-data-cache";
import { controlled, flush, rejectCall, resolveCall, show, state, teardown } from "./use-async-data.test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(teardown);

describe("useAsyncData 停用停在最后一帧", () => {
  it("开 → 关:失败态也原样停住(error / failure 保留),不再加载", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/frozen-failure" } });
    const cause = { status: 500 };
    await rejectCall(source.calls[0], cause);
    await show({ load: source.load, enabled: false, options: { key: "/t/frozen-failure" } });
    expect(state()).toMatchObject({ data: null, loading: false, refreshing: false, error: true, failure: cause });
  });

  it("开 → 关:复查中停用,保留数据、不亮 refreshing,在途复查被中止且结果不落地", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/frozen-refresh" } });
    await resolveCall(source.calls[0], "v1");
    await flush(() => state().reload());
    expect(state()).toMatchObject({ data: "v1", refreshing: true });
    await show({ load: source.load, enabled: false, options: { key: "/t/frozen-refresh" } });
    expect(state()).toMatchObject({ data: "v1", loading: false, refreshing: false });
    expect(source.calls[1].signal.aborted).toBe(true);
    await resolveCall(source.calls[1], "late");
    expect(state().data).toBe("v1");
  });

  it("停用期间不发请求:reload、失效、写穿、换键都不触发,画面不动", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/idle?p=1" } });
    await resolveCall(source.calls[0], "v1");
    await show({ load: source.load, enabled: false, options: { key: "/t/idle?p=1" } });
    await flush(() => state().reload());
    await flush(() => invalidateAsyncData("/t/idle"));
    await flush(() => replaceAsyncData("/t/idle?p=1", "v2"));
    await show({ load: source.load, enabled: false, options: { key: "/t/idle?p=2" } });
    expect(source.calls).toHaveLength(1);
    expect(state()).toMatchObject({ data: "v1", loading: false, refreshing: false });
  });

  it("登出清缓存时,关着的钩子也丢掉最后一帧且不重取", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/logout" } });
    await resolveCall(source.calls[0], "previous-user");
    await show({ load: source.load, enabled: false, options: { key: "/t/logout" } });
    await flush(() => clearAsyncDataCache());
    expect(state()).toMatchObject({ data: null, loading: false, refreshing: false, error: false });
    expect(source.calls).toHaveLength(1);
  });
});

describe("useAsyncData 停用后重新打开", () => {
  it("关着时换了键,重新打开回加载态,不把 A 的数据当成 B 的", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/pick/a" } });
    await resolveCall(source.calls[0], "A");
    await show({ load: source.load, enabled: false, options: { key: "/t/pick/a" } });
    await show({ load: source.load, enabled: false, options: { key: "/t/pick/b" } });
    await show({ load: source.load, enabled: true, options: { key: "/t/pick/b" } });
    expect(state()).toMatchObject({ data: null, loading: true, refreshing: false, stale: false });
    expect(source.calls).toHaveLength(2);
    await resolveCall(source.calls[1], "B");
    expect(state()).toMatchObject({ data: "B", loading: false });
  });

  it("同键失效后重新打开:回加载态并重取,不把停用前那一帧当新数据", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/reopen/1" } });
    await resolveCall(source.calls[0], "before-write");
    await show({ load: source.load, enabled: false, options: { key: "/t/reopen/1" } });
    await flush(() => invalidateAsyncData("/t/reopen"));
    expect(state().data).toBe("before-write");
    await show({ load: source.load, enabled: true, options: { key: "/t/reopen/1" } });
    expect(state()).toMatchObject({ data: null, loading: true, refreshing: false });
    expect(source.calls).toHaveLength(2);
    await resolveCall(source.calls[1], "after-write");
    expect(state()).toMatchObject({ data: "after-write", loading: false });
  });

  it("同键有缓存时重新打开:画缓存(而非停用前那一帧)并复查", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/reopen/2" } });
    await resolveCall(source.calls[0], "v1");
    await show({ load: source.load, enabled: false, options: { key: "/t/reopen/2" } });
    await flush(() => replaceAsyncData("/t/reopen/2", "v2"));
    expect(state().data).toBe("v1");
    await show({ load: source.load, enabled: true, options: { key: "/t/reopen/2" } });
    expect(state()).toMatchObject({ data: "v2", loading: false, refreshing: true });
    expect(source.calls).toHaveLength(2);
  });
});

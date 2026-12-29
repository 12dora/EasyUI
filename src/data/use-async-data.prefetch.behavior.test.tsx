// @vitest-environment happy-dom
/**
 * 用户风险:悬停预热过的页面打开时仍先闪骨架;预取落地把正在画的页面改画成别的数据、
 * 或打断页面自己的在途加载。
 */
import { afterEach, describe, expect, it } from "vitest";

import { clearAsyncDataCache, prefetchAsyncData, readAsyncData } from "./async-data-cache";
import { controlled, flush, rejectCall, resolveCall, show, state, teardown } from "./use-async-data.test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(teardown);

describe("useAsyncData 与 prefetchAsyncData", () => {
  it("预取过的键:挂载首帧直接有数据(无首屏加载),后台复查", async () => {
    await prefetchAsyncData("/t/forms", async () => "warm");
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/forms" } });
    expect(state()).toMatchObject({ data: "warm", loading: false, refreshing: true });
    expect(source.calls).toHaveLength(1);
    await resolveCall(source.calls[0], "fresh");
    expect(state()).toMatchObject({ data: "fresh", refreshing: false });
  });

  it("钩子加载在飞时预取并入它:不另发请求、不改画、不打断在途加载", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/busy" } });
    expect(state().loading).toBe(true);
    const warm = controlled();
    await flush(() => {
      void prefetchAsyncData("/t/busy", warm.load);
    });
    expect(warm.calls).toHaveLength(0);
    expect(state()).toMatchObject({ data: null, loading: true });
    expect(source.calls).toHaveLength(1);
    expect(source.calls[0].signal.aborted).toBe(false);
    await resolveCall(source.calls[0], "page");
    expect(state().data).toBe("page");
    expect(readAsyncData("/t/busy")).toBe("page");
  });
});

describe("useAsyncData 并入在途预取", () => {
  it("同 key 预取在飞时挂载:并入它,不另发请求", async () => {
    const warm = controlled();
    const page = controlled();
    void prefetchAsyncData("/t/join", warm.load);
    await show({ load: page.load, options: { key: "/t/join" } });
    expect(state().loading).toBe(true);
    await resolveCall(warm.calls[0], "warm");
    expect(state()).toMatchObject({ data: "warm", loading: false, refreshing: false });
    expect(warm.calls).toHaveLength(1);
    expect(page.calls).toHaveLength(0);
  });

  it("预取失败:钩子改为自己加载", async () => {
    const warm = controlled();
    const page = controlled();
    void prefetchAsyncData("/t/join-fail", warm.load);
    await show({ load: page.load, options: { key: "/t/join-fail" } });
    await rejectCall(warm.calls[0], { status: 503 });
    expect(page.calls).toHaveLength(1);
    await resolveCall(page.calls[0], "own");
    expect(state()).toMatchObject({ data: "own", loading: false, error: false });
  });

  it("等待期间缓存被清空:作废的预取不再并入,钩子按新身份自己加载", async () => {
    const warm = controlled();
    const page = controlled();
    void prefetchAsyncData("/t/join-clear", warm.load);
    await show({ load: page.load, options: { key: "/t/join-clear" } });
    await flush(() => clearAsyncDataCache());
    expect(warm.calls[0].signal.aborted).toBe(true);
    expect(page.calls).toHaveLength(1);
    await resolveCall(warm.calls[0], "alice");
    await resolveCall(page.calls[0], "bob");
    expect(state().data).toBe("bob");
    expect(readAsyncData("/t/join-clear")).toBe("bob");
  });
});

// @vitest-environment happy-dom
/**
 * 用户风险:任意一次无关的 `invalidateAsyncData` 让在途响应没写进缓存,画面上是新值、缓存里是旧值,
 * 之后 `replaceAsyncData` 更新函数拿到的 `prev` 比屏幕旧,写穿合并把字段回滚。
 * 钉住:代号按键判断 —— 别的键失效不影响本键写缓存,本键自己失效则旧响应不得复活。
 */
import { afterEach, describe, expect, it } from "vitest";

import { clearAsyncDataCache, hasAsyncData, invalidateAsyncData, readAsyncData, replaceAsyncData } from "./async-data-cache";
import { controlled, flush, resolveCall, show, state, teardown } from "./use-async-data.test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(teardown);

describe("useAsyncData · 缓存与屏幕一致", () => {
  it("在途期间别的键被失效:响应照常写缓存,updater 的 prev 就是屏幕上的值", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/profile" } });
    await flush(() => invalidateAsyncData("/t/orders"));
    await resolveCall(source.calls[0], "v1");
    expect(state().data).toBe("v1");
    expect(readAsyncData("/t/profile")).toBe("v1");

    const seen: (string | undefined)[] = [];
    await flush(() =>
      replaceAsyncData<string>("/t/profile", (prev) => {
        seen.push(prev);
        return `${prev}+patch`;
      }),
    );
    expect(seen).toEqual(["v1"]);
    expect(state().data).toBe("v1+patch");
    expect(readAsyncData("/t/profile")).toBe("v1+patch");
  });

  it("在途期间多次无关失效:不中止也不影响本键", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/a" } });
    await flush(() => {
      invalidateAsyncData("/t/b");
      invalidateAsyncData("/t/c");
      invalidateAsyncData("/t/a/other");
    });
    expect(source.calls[0].signal.aborted).toBe(false);
    await resolveCall(source.calls[0], "A");
    expect(readAsyncData("/t/a")).toBe("A");
  });

  it("在途期间本键被失效:旧响应不写缓存、不上屏,重读的结果才落地", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/orders?p=1" } });
    await flush(() => invalidateAsyncData("/t/orders"));
    expect(source.calls[0].signal.aborted).toBe(true);
    await resolveCall(source.calls[0], "stale");
    expect(hasAsyncData("/t/orders?p=1")).toBe(false);
    expect(state().data).toBeNull();
    await resolveCall(source.calls[1], "fresh");
    expect(state().data).toBe("fresh");
    expect(readAsyncData("/t/orders?p=1")).toBe("fresh");
  });

  it("在途期间被清空:旧响应不写缓存", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/who" } });
    await flush(() => clearAsyncDataCache({ refetch: false }));
    await resolveCall(source.calls[0], "alice");
    expect(hasAsyncData("/t/who")).toBe(false);
  });
});

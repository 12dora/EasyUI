// @vitest-environment happy-dom
/**
 * 用户风险:`key: ""` 被当成「没给键」,SWR 悄悄失效——重挂不画缓存,`load` 引用不稳时每次渲染都重新请求。
 */
import { afterEach, describe, expect, it } from "vitest";

import { controlled, resolveCall, show, state, teardown, unmountProbe } from "./use-async-data.test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(teardown);

describe("useAsyncData 空串键", () => {
  it("空串是普通的缓存键:重挂先画缓存再后台复查", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "" } });
    await resolveCall(source.calls[0], "v1");
    await unmountProbe();
    await show({ load: source.load, options: { key: "" } });
    expect(state()).toMatchObject({ data: "v1", loading: false, refreshing: true });
    expect(source.calls).toHaveLength(2);
  });

  it("有键时 load 引用变化不触发重取", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "" } });
    await resolveCall(source.calls[0], "v1");
    await show({ load: (signal) => source.load(signal), options: { key: "" } });
    expect(source.calls).toHaveLength(1);
    expect(state().data).toBe("v1");
  });

  it("null 仍是「不缓存」:重挂回到加载态", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: null } });
    await resolveCall(source.calls[0], "v1");
    await unmountProbe();
    await show({ load: source.load, options: { key: null } });
    expect(state()).toMatchObject({ data: null, loading: true });
  });
});

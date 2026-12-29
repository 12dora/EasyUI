// @vitest-environment happy-dom
/**
 * 用户风险:写操作之后画面仍停在写之前的数据、乐观写入被迟到的旧响应盖回去、
 * 登出后下一个人先看到上一个人的列表、失败态与失效事件互相拉扯成重取死循环。
 */
import { afterEach, describe, expect, it } from "vitest";

import { clearAsyncDataCache, invalidateAsyncData, replaceAsyncData } from "./async-data-cache";
import { readAsyncData } from "./index";
import { controlled, flush, rejectCall, resolveCall, show, state, teardown } from "./use-async-data.test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(teardown);

describe("useAsyncData 缓存事件", () => {
  it("invalidate 让命中前缀的钩子保留旧数据并复查,在途旧响应被丢弃", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/orders?p=1" } });
    await resolveCall(source.calls[0], "v1");
    await flush(() => invalidateAsyncData("/t/orders"));
    expect(state()).toMatchObject({ data: "v1", refreshing: true, loading: false });
    expect(source.calls).toHaveLength(2);
    await flush(() => invalidateAsyncData("/t/orders"));
    expect(source.calls[1].signal.aborted).toBe(true);
    await resolveCall(source.calls[1], "stale");
    expect(state().data).toBe("v1");
    await resolveCall(source.calls[2], "v2");
    expect(state()).toMatchObject({ data: "v2", refreshing: false });
  });

  it("前缀不命中的钩子不受影响", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/other" } });
    await resolveCall(source.calls[0], "A");
    await flush(() => invalidateAsyncData("/t/orders"));
    expect(source.calls).toHaveLength(1);
    expect(state().refreshing).toBe(false);
  });

  it("clear 丢掉数据并按新身份重取", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/who" } });
    await resolveCall(source.calls[0], "alice");
    await flush(() => clearAsyncDataCache());
    expect(state()).toMatchObject({ data: null, loading: true });
    expect(source.calls).toHaveLength(2);
    await resolveCall(source.calls[1], "bob");
    expect(state().data).toBe("bob");
  });

  it("clear({ refetch: false }) 丢数据但不发请求", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/leave" } });
    await resolveCall(source.calls[0], "alice");
    await flush(() => clearAsyncDataCache({ refetch: false }));
    expect(state()).toMatchObject({ data: null, loading: false });
    expect(source.calls).toHaveLength(1);
  });

  it("保留旧数据 + 亮错误的钩子被失效事件重取,画面不再停在写之前的数据", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/kept-error" } });
    await resolveCall(source.calls[0], "v1");
    await flush(() => state().reload());
    await rejectCall(source.calls[1], { status: 503 });
    expect(state()).toMatchObject({ data: "v1", error: true });
    await flush(() => invalidateAsyncData("/t/kept-error"));
    expect(state()).toMatchObject({ data: "v1", refreshing: true, error: false });
    expect(source.calls).toHaveLength(3);
    await resolveCall(source.calls[2], "v2");
    expect(state()).toMatchObject({ data: "v2", error: false });
  });

  it("失效触发的重取又失败:后续失效不再重取,成功后恢复", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/loop" } });
    await resolveCall(source.calls[0], "v1");
    await flush(() => state().reload());
    await rejectCall(source.calls[1], { status: 503 });
    await flush(() => invalidateAsyncData("/t/loop"));
    await rejectCall(source.calls[2], { status: 503 });
    await flush(() => invalidateAsyncData("/t/loop"));
    expect(source.calls).toHaveLength(3);
    expect(state()).toMatchObject({ data: "v1", error: true });
    await flush(() => state().reload());
    await resolveCall(source.calls[3], "v2");
    await flush(() => invalidateAsyncData("/t/loop"));
    expect(source.calls).toHaveLength(5);
  });

  it("已处于失败态的钩子不被失效事件拉进重取死循环", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/failed" } });
    await rejectCall(source.calls[0], { status: 500 });
    await flush(() => invalidateAsyncData("/t/failed"));
    expect(source.calls).toHaveLength(1);
    expect(state().error).toBe(true);
  });
});

describe("useAsyncData 写穿事件", () => {
  it("replace 打断在途读取:画新数据,丢弃旧响应,立即用新信号重读一次", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/item" } });
    await resolveCall(source.calls[0], "v1");
    await flush(() => state().reload());
    await flush(() => replaceAsyncData("/t/item", "optimistic"));
    expect(state()).toMatchObject({ data: "optimistic", refreshing: true, loading: false });
    expect(source.calls[1].signal.aborted).toBe(true);
    expect(source.calls).toHaveLength(3);
    expect(source.calls[2].signal).not.toBe(source.calls[1].signal);
    await resolveCall(source.calls[1], "old-response");
    expect(state().data).toBe("optimistic");
    await resolveCall(source.calls[2], "after-write");
    expect(state()).toMatchObject({ data: "after-write", refreshing: false });
  });

  it("replace 时没有读取在途:只改画,不发请求", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/idle-write" } });
    await resolveCall(source.calls[0], "v1");
    await flush(() => replaceAsyncData("/t/idle-write", "saved"));
    expect(state()).toMatchObject({ data: "saved", refreshing: false });
    expect(source.calls).toHaveLength(1);
  });

  it("replace({ refetch: false }) 与 refetchOnReplace: false:作废在途读取但不重读", async () => {
    const writer = controlled();
    await show({ load: writer.load, options: { key: "/t/no-reread" } });
    await resolveCall(writer.calls[0], "v1");
    await flush(() => state().reload());
    await flush(() => replaceAsyncData("/t/no-reread", "saved", { refetch: false }));
    expect(writer.calls).toHaveLength(2);
    expect(writer.calls[1].signal.aborted).toBe(true);
    expect(state()).toMatchObject({ data: "saved", refreshing: false });
    const reader = controlled();
    await show({ load: reader.load, options: { key: "/t/opt-out", refetchOnReplace: false } });
    await flush(() => replaceAsyncData("/t/opt-out", "saved"));
    expect(reader.calls).toHaveLength(1);
    expect(reader.calls[0].signal.aborted).toBe(true);
    expect(state()).toMatchObject({ data: "saved", loading: false, refreshing: false });
  });

  it("replace 更新函数:合并已提交数据,作废在途读取并改画", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/merge" } });
    await resolveCall(source.calls[0], { name: "a", n: 1 });
    await flush(() => state().reload());
    await flush(() => replaceAsyncData<{ name: string; n: number }>("/t/merge", (prev) => ({ name: "", ...prev, n: 2 })));
    expect(state()).toMatchObject({ data: { name: "a", n: 2 }, refreshing: true });
    expect(source.calls[1].signal.aborted).toBe(true);
    await resolveCall(source.calls[1], { name: "old", n: 0 });
    expect(state().data).toEqual({ name: "a", n: 2 });
    expect(readAsyncData("/t/merge")).toEqual({ name: "a", n: 2 });
  });
});

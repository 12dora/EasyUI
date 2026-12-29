// @vitest-environment happy-dom
/**
 * 用户风险:慢的旧响应覆盖新结果、换资源时把 A 的数据当成 B 的、被撤销权限后仍画着旧数据、
 * 登出后下一个人先看到上一个人的列表。
 */
import { useEffect } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { hasAsyncData } from "./async-data-cache";
import { useAsyncData, type AsyncDataOptions } from "./use-async-data";
import { controlled, flush, mountOwn, rejectCall, resolveCall, show, state, teardown, unmountProbe } from "./use-async-data.test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(teardown);

describe("useAsyncData 基本状态", () => {
  it("首帧 loading,成功后给出数据", async () => {
    const source = controlled();
    await show({ load: source.load });
    expect(state()).toMatchObject({ data: null, loading: true, refreshing: false, stale: false, error: false });
    await resolveCall(source.calls[0], "A");
    expect(state()).toMatchObject({ data: "A", loading: false, refreshing: false, error: false, failure: null });
  });

  it("失败给出 error 与 failure,没有数据", async () => {
    const source = controlled();
    await show({ load: source.load });
    const cause = { status: 500 };
    await rejectCall(source.calls[0], cause);
    expect(state()).toMatchObject({ data: null, loading: false, error: true, failure: cause });
  });

  it("同步抛错的 load 也落入 error", async () => {
    const cause = new Error("boom");
    await show({
      load: () => {
        throw cause;
      },
    });
    await flush(() => undefined);
    expect(state()).toMatchObject({ error: true, failure: cause, loading: false });
  });

  it("enabled 为 false 不发请求且 loading 恒为 false,翻成 true 才加载", async () => {
    const source = controlled();
    await show({ load: source.load, enabled: false });
    expect(state()).toMatchObject({ loading: false, data: null });
    expect(source.calls).toHaveLength(0);
    await show({ load: source.load, enabled: true });
    expect(state().loading).toBe(true);
    expect(source.calls).toHaveLength(1);
  });

  it("开 → 关:停在最后一帧(保留数据、不加载、不发请求),供弹窗退场动画", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/closing-dialog" } });
    await resolveCall(source.calls[0], "picked");
    await show({ load: source.load, options: { key: "/t/closing-dialog" }, enabled: false });
    expect(state()).toMatchObject({ data: "picked", loading: false, refreshing: false, stale: false, error: false });
    expect(source.calls).toHaveLength(1);
  });

  it("开 → 关:加载中立即回到停用态并中止在途请求,迟到的结果不落地", async () => {
    const source = controlled();
    await show({ load: source.load });
    await show({ load: source.load, enabled: false });
    expect(state()).toMatchObject({ data: null, loading: false });
    expect(source.calls[0].signal.aborted).toBe(true);
    await resolveCall(source.calls[0], "late");
    expect(state().data).toBeNull();
  });

  it("重新打开(关 → 开)丢掉旧数据回加载态", async () => {
    const source = controlled();
    await show({ load: source.load });
    await resolveCall(source.calls[0], "A");
    await show({ load: source.load, enabled: false });
    await show({ load: source.load, enabled: true });
    expect(state()).toMatchObject({ data: null, loading: true });
  });
});

describe("useAsyncData 竞态与中止", () => {
  it("先慢后快:只有最后一次发出的请求落地", async () => {
    const slow = controlled();
    const fast = controlled();
    await show({ load: slow.load });
    await show({ load: fast.load });
    expect(slow.calls[0].signal.aborted).toBe(true);
    await resolveCall(fast.calls[0], "fast");
    await resolveCall(slow.calls[0], "slow");
    expect(state().data).toBe("fast");
  });

  it("卸载时中止在途请求", async () => {
    const source = controlled();
    await show({ load: source.load });
    await unmountProbe();
    expect(source.calls[0].signal.aborted).toBe(true);
  });

  it("给了 key 时 load 引用变化不触发重取", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/stable" } });
    await resolveCall(source.calls[0], "A");
    await show({ load: (signal) => source.load(signal), options: { key: "/t/stable" } });
    expect(source.calls).toHaveLength(1);
  });

  it("key 变化重取,而且新键用最新的 load", async () => {
    const first = controlled();
    const second = controlled();
    await show({ load: first.load, options: { key: "/t/k1" } });
    await show({ load: second.load, options: { key: "/t/k2" } });
    expect(first.calls[0].signal.aborted).toBe(true);
    expect(second.calls).toHaveLength(1);
  });
});

describe("useAsyncData 换键与 keepPrevious", () => {
  it("换资源默认回加载态,不把 A 的数据当成 B 的", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/w/A" } });
    await resolveCall(source.calls[0], "A");
    await show({ load: source.load, options: { key: "/t/w/B" } });
    expect(state()).toMatchObject({ data: null, loading: true, stale: false });
  });

  it("keepPrevious 换资源继续画 A 并标 stale,B 落地后恢复", async () => {
    const source = controlled();
    const options = (key: string): AsyncDataOptions => ({ key, keepPrevious: true });
    await show({ load: source.load, options: options("/t/w/A") });
    await resolveCall(source.calls[0], "A");
    await show({ load: source.load, options: options("/t/w/B") });
    expect(state()).toMatchObject({ data: "A", loading: false, refreshing: true, stale: true });
    await resolveCall(source.calls[1], "B");
    expect(state()).toMatchObject({ data: "B", refreshing: false, stale: false });
  });

  it("keepPrevious 下新键失败:清掉旧数据再亮错误", async () => {
    const source = controlled();
    const options = (key: string): AsyncDataOptions => ({ key, keepPrevious: true });
    await show({ load: source.load, options: options("/t/w/A") });
    await resolveCall(source.calls[0], "A");
    await show({ load: source.load, options: options("/t/w/B") });
    await rejectCall(source.calls[1], { status: 500 });
    expect(state()).toMatchObject({ data: null, error: true, stale: false });
  });

  it("只改查询串:留着上一份数据复查,不闪回加载态", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/list?page=1" } });
    await resolveCall(source.calls[0], "p1");
    await show({ load: source.load, options: { key: "/t/list?page=2" } });
    expect(state()).toMatchObject({ data: "p1", loading: false, refreshing: true, stale: false });
    await resolveCall(source.calls[1], "p2");
    expect(state()).toMatchObject({ data: "p2", refreshing: false, stale: false });
  });

  it("同路径换查询串的复查失败:保留数据亮错误,stale 仍为 false", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/list2?page=1" } });
    await resolveCall(source.calls[0], "p1");
    await show({ load: source.load, options: { key: "/t/list2?page=2" } });
    await rejectCall(source.calls[1], { status: 503 });
    expect(state()).toMatchObject({ data: "p1", error: true, stale: false });
  });

  it("keepPrevious 跨资源后回到同一路径,stale 复位", async () => {
    const source = controlled();
    const options = (key: string): AsyncDataOptions => ({ key, keepPrevious: true });
    await show({ load: source.load, options: options("/t/x/A?p=1") });
    await resolveCall(source.calls[0], "A1");
    await show({ load: source.load, options: options("/t/x/B") });
    expect(state().stale).toBe(true);
    await show({ load: source.load, options: options("/t/x/B?p=2") });
    expect(state()).toMatchObject({ data: "A1", stale: true });
    await resolveCall(source.calls[2], "B2");
    expect(state()).toMatchObject({ data: "B2", stale: false });
  });
});

describe("useAsyncData 缓存与重载", () => {
  it("类实例数据按引用缓存,命中时仍是同一原型", async () => {
    class Money {
      constructor(readonly amount: number) {}
      format() {
        return `¥${this.amount}`;
      }
    }
    const first: { load: (signal: AbortSignal) => Promise<Money> } = { load: () => Promise.resolve(new Money(5)) };
    let seen: Money | null = null;
    function MoneyProbe() {
      const result = useAsyncData(first.load, true, { key: "/t/money" });
      useEffect(() => {
        seen = result.data;
      });
      return null;
    }
    await mountOwn(<MoneyProbe />);
    await flush(() => undefined);
    await mountOwn(<MoneyProbe />);
    expect(seen).toBeInstanceOf(Money);
    expect((seen as unknown as Money).format()).toBe("¥5");
  });

  it("缓存命中立即给数据并 refreshing,复查落地后更新缓存", async () => {
    const first = controlled();
    await show({ load: first.load, options: { key: "/t/cache" } });
    await resolveCall(first.calls[0], "old");
    await unmountProbe();
    const second = controlled();
    await show({ load: second.load, options: { key: "/t/cache" } });
    expect(state()).toMatchObject({ data: "old", loading: false, refreshing: true });
    await resolveCall(second.calls[0], "new");
    expect(state()).toMatchObject({ data: "new", refreshing: false });
  });

  it("有数据时 reload 保留数据并 refreshing", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/reload" } });
    await resolveCall(source.calls[0], "A");
    await flush(() => state().reload());
    expect(state()).toMatchObject({ data: "A", loading: false, refreshing: true });
    await resolveCall(source.calls[1], "B");
    expect(state()).toMatchObject({ data: "B", refreshing: false });
  });

  it("没有数据时 reload 回到 loading,并清掉错误", async () => {
    const source = controlled();
    await show({ load: source.load });
    await rejectCall(source.calls[0], { status: 500 });
    await flush(() => state().reload());
    expect(state()).toMatchObject({ data: null, loading: true, error: false, failure: null });
    expect(source.calls).toHaveLength(2);
  });

  it("同键失败保留数据只亮 error", async () => {
    const source = controlled();
    await show({ load: source.load, options: { key: "/t/keep" } });
    await resolveCall(source.calls[0], "A");
    await flush(() => state().reload());
    await rejectCall(source.calls[1], { status: 503 });
    expect(state()).toMatchObject({ data: "A", error: true, refreshing: false });
  });
});

describe("useAsyncData 撤销", () => {
  it.each([401, 403, 404])("状态 %i 清掉画面数据与缓存", async (status) => {
    const source = controlled();
    await show({ load: source.load, options: { key: `/t/revoke/${status}` } });
    await resolveCall(source.calls[0], "A");
    await flush(() => state().reload());
    await rejectCall(source.calls[1], { status });
    expect(state()).toMatchObject({ data: null, error: true });
    expect(hasAsyncData(`/t/revoke/${status}`)).toBe(false);
  });

  it("自定义 isRevoked 覆盖默认判定", async () => {
    const source = controlled();
    const options: AsyncDataOptions = { key: "/t/custom", isRevoked: (failure) => (failure as { code?: string }).code === "GONE" };
    await show({ load: source.load, options });
    await resolveCall(source.calls[0], "A");
    await flush(() => state().reload());
    await rejectCall(source.calls[1], { code: "GONE", status: 500 });
    expect(state().data).toBeNull();
    expect(hasAsyncData("/t/custom")).toBe(false);
  });
});

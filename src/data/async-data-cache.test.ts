import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ASYNC_DATA_MAX_ENTRIES,
  asyncDataGeneration,
  clearAsyncDataCache,
  dropAsyncData,
  hasAsyncData,
  invalidateAsyncData,
  pendingPrefetch,
  prefetchAsyncData,
  readAsyncData,
  replaceAsyncData,
  subscribeAsyncData,
  writeAsyncData,
  type AsyncDataEvent,
} from "./async-data-cache";

/** 默认当作浏览器环境(缓存在服务端是空操作);服务端用例自行把 window 置空。 */
beforeEach(() => {
  vi.stubGlobal("window", {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.stubGlobal("window", {});
  clearAsyncDataCache({ refetch: false });
  vi.unstubAllGlobals();
});

function put(key: string, value: unknown): void {
  writeAsyncData(key, value, asyncDataGeneration(key));
}

describe("async-data-cache 读写", () => {
  it("写入与读出都是深拷贝,就地修改碰不到缓存本体", () => {
    const source = { rows: [1, 2, 3] };
    put("/orders", source);
    source.rows.push(4);
    const first = readAsyncData<{ rows: number[] }>("/orders");
    expect(first?.rows).toEqual([1, 2, 3]);
    first?.rows.splice(0, 3);
    expect(readAsyncData<{ rows: number[] }>("/orders")?.rows).toEqual([1, 2, 3]);
  });

  it("未命中读出 undefined,hasAsyncData / dropAsyncData 按键生效", () => {
    expect(readAsyncData("/missing")).toBeUndefined();
    put("/a", 1);
    expect(hasAsyncData("/a")).toBe(true);
    dropAsyncData("/a");
    expect(hasAsyncData("/a")).toBe(false);
  });

  it("不可克隆的值退回原引用而不是抛错", () => {
    const value = { run: () => 1 };
    put("/fn", value);
    expect(readAsyncData("/fn")).toBe(value);
  });

  it("起飞之后这个键被清空或失效的结果不再写回", () => {
    const startedAt = asyncDataGeneration("/late");
    invalidateAsyncData("/lat");
    writeAsyncData("/late", 1, startedAt);
    expect(hasAsyncData("/late")).toBe(false);
    const again = asyncDataGeneration("/late");
    clearAsyncDataCache({ refetch: false });
    writeAsyncData("/late", 2, again);
    expect(hasAsyncData("/late")).toBe(false);
  });

  it("起飞之后别的键被失效:结果照常写回(按键代号,不受全局事件影响)", () => {
    const startedAt = asyncDataGeneration("/me");
    invalidateAsyncData("/orders");
    invalidateAsyncData("/me/other");
    writeAsyncData("/me", "alice", startedAt);
    expect(readAsyncData("/me")).toBe("alice");
  });

  it("invalidate 之后再有 200 个前缀把它挤出失效表:此前起飞的同前缀响应仍不写回", () => {
    const startedAt = asyncDataGeneration("/k0/x");
    invalidateAsyncData("/k0");
    for (let i = 0; i < 200; i += 1) invalidateAsyncData(`/q${i}`);
    writeAsyncData("/k0/x", 1, startedAt);
    expect(hasAsyncData("/k0/x")).toBe(false);
    // 挤出之后起飞的新请求不受影响。
    put("/k0/y", 2);
    expect(readAsyncData("/k0/y")).toBe(2);
  });

  it("失效表超过上限挤出旧条目后,更早起飞的结果仍不写回", () => {
    const startedAt = asyncDataGeneration("/k0/x");
    for (let i = 0; i < 250; i += 1) invalidateAsyncData(`/p${i}`);
    expect(asyncDataGeneration("/k0/x")).toBeGreaterThan(startedAt);
    writeAsyncData("/k0/x", 1, startedAt);
    expect(hasAsyncData("/k0/x")).toBe(false);
  });
});

describe("async-data-cache LRU", () => {
  it("超过上限淘汰最久未使用的条目", () => {
    for (let i = 0; i < ASYNC_DATA_MAX_ENTRIES; i += 1) put(`/k${i}`, i);
    put("/overflow", 1);
    expect(hasAsyncData("/k0")).toBe(false);
    expect(hasAsyncData("/k1")).toBe(true);
    expect(hasAsyncData("/overflow")).toBe(true);
  });

  it("读取会刷新最近使用,被读过的条目不先被淘汰", () => {
    for (let i = 0; i < ASYNC_DATA_MAX_ENTRIES; i += 1) put(`/k${i}`, i);
    readAsyncData("/k0");
    put("/overflow", 1);
    expect(hasAsyncData("/k0")).toBe(true);
    expect(hasAsyncData("/k1")).toBe(false);
  });
});

describe("async-data-cache 失效与事件", () => {
  it("invalidate 按前缀(含整键)删除,只递增命中键的代号", () => {
    put("/orders?page=1", 1);
    put("/orders/7", 2);
    put("/customers", 3);
    const before = asyncDataGeneration("/orders?page=1");
    const other = asyncDataGeneration("/customers");
    invalidateAsyncData("/orders");
    expect(hasAsyncData("/orders?page=1")).toBe(false);
    expect(hasAsyncData("/orders/7")).toBe(false);
    expect(hasAsyncData("/customers")).toBe(true);
    expect(asyncDataGeneration("/orders?page=1")).toBeGreaterThan(before);
    expect(asyncDataGeneration("/customers")).toBe(other);
  });

  it("clear 清空全部,refetch 默认为真", () => {
    const events: AsyncDataEvent[] = [];
    const off = subscribeAsyncData((event) => events.push(event));
    put("/a", 1);
    clearAsyncDataCache();
    clearAsyncDataCache({ refetch: false });
    off();
    expect(hasAsyncData("/a")).toBe(false);
    expect(events).toEqual([
      { kind: "clear", refetch: true },
      { kind: "clear", refetch: false },
    ]);
  });

  it("replace 写穿且不递增代号,并通知订阅者", () => {
    const listener = vi.fn();
    const off = subscribeAsyncData(listener);
    const before = asyncDataGeneration("/orders/7");
    replaceAsyncData("/orders/7", { status: "paid" });
    off();
    expect(readAsyncData("/orders/7")).toEqual({ status: "paid" });
    expect(asyncDataGeneration("/orders/7")).toBe(before);
    expect(listener).toHaveBeenCalledWith({ kind: "replace", key: "/orders/7", refetch: true });
  });

  it("replace 更新函数:合并已有条目,prev 是拷贝", () => {
    replaceAsyncData("/orders/8", { status: "open", lines: [1] });
    const listener = vi.fn();
    const off = subscribeAsyncData(listener);
    replaceAsyncData<{ status: string; lines: number[]; paid?: boolean }>("/orders/8", (prev) => {
      prev?.lines.push(99);
      return { status: "", lines: [], ...prev, paid: true };
    });
    off();
    expect(readAsyncData("/orders/8")).toEqual({ status: "open", lines: [1, 99], paid: true });
    expect(listener).toHaveBeenCalledWith({ kind: "replace", key: "/orders/8", refetch: true });
  });

  it("replace 更新函数:未命中时 prev 为 undefined 仍写入;改 prev 不污染缓存", () => {
    const seen: unknown[] = [];
    replaceAsyncData<number[]>("/fresh", (prev) => {
      seen.push(prev);
      return [1];
    });
    expect(seen).toEqual([undefined]);
    expect(readAsyncData("/fresh")).toEqual([1]);
    replaceAsyncData<number[]>("/fresh", (prev) => {
      prev?.push(2);
      return [7];
    });
    expect(readAsyncData("/fresh")).toEqual([7]);
    let captured: number[] | undefined;
    replaceAsyncData<number[]>("/fresh", (prev) => {
      captured = prev;
      return prev ?? [];
    });
    captured?.push(8);
    expect(readAsyncData("/fresh")).toEqual([7]);
  });

  it("退订后不再收到事件", () => {
    const listener = vi.fn();
    subscribeAsyncData(listener)();
    invalidateAsyncData("/x");
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("async-data-cache 克隆策略", () => {
  class Money {
    constructor(readonly amount: number) {}
  }

  it("含类实例的值按引用存取,保留原型", () => {
    const value = { total: new Money(9) };
    put("/money", value);
    expect(readAsyncData<typeof value>("/money")).toBe(value);
  });

  it("嵌在数组 / Map / Set 里的类实例同样被识别", () => {
    const inArray = [new Money(1)];
    const inMap = new Map([["a", new Money(2)]]);
    const inSet = new Set([new Money(3)]);
    put("/array", inArray);
    put("/map", inMap);
    put("/set", inSet);
    expect(readAsyncData("/array")).toBe(inArray);
    expect(readAsyncData("/map")).toBe(inMap);
    expect(readAsyncData("/set")).toBe(inSet);
  });

  it("Map / Set / Date 与循环引用的普通数据仍深拷贝", () => {
    const cyclic: { self?: unknown; when: Date; tags: Set<string> } = { when: new Date(0), tags: new Set(["a"]) };
    cyclic.self = cyclic;
    put("/plain", cyclic);
    const read = readAsyncData<typeof cyclic>("/plain");
    expect(read).not.toBe(cyclic);
    expect(read?.when).toEqual(new Date(0));
    expect(read?.tags).toEqual(new Set(["a"]));
    expect(read?.self).toBe(read);
  });
});

/** 可手动结算的 load:记下收到的信号与结算函数。 */
function deferredLoad<T>() {
  const calls: { signal: AbortSignal; resolve: (value: T) => void; reject: (cause: unknown) => void }[] = [];
  const load = vi.fn(
    (signal: AbortSignal) =>
      new Promise<T>((resolve, reject) => {
        calls.push({ signal, resolve, reject });
      }),
  );
  return { load, calls };
}

describe("async-data-cache 预取:写入条件", () => {
  it("键不存在时加载并写入,且不发任何事件", async () => {
    const listener = vi.fn();
    const off = subscribeAsyncData(listener);
    const before = asyncDataGeneration("/forms");
    await prefetchAsyncData("/forms", async () => ({ rows: [1] }));
    off();
    expect(readAsyncData("/forms")).toEqual({ rows: [1] });
    expect(asyncDataGeneration("/forms")).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it("键已存在时不调用 load,原值不变", async () => {
    put("/forms", "page");
    const load = vi.fn(async () => "prefetched");
    await prefetchAsyncData("/forms", load);
    expect(load).not.toHaveBeenCalled();
    expect(readAsyncData("/forms")).toBe("page");
  });

  it("飞行期间别人写入了这个键:保留对方的数据", async () => {
    const source = deferredLoad<string>();
    const pending = prefetchAsyncData("/forms", source.load);
    put("/forms", "page");
    source.calls[0].resolve("prefetched");
    await pending;
    expect(readAsyncData("/forms")).toBe("page");
  });

  it("飞行期间这个键被清空或失效:信号中止,迟到的结果不写回", async () => {
    for (const reset of [() => clearAsyncDataCache({ refetch: false }), () => invalidateAsyncData("/m")]) {
      const source = deferredLoad<string>();
      const pending = prefetchAsyncData("/me", source.load);
      reset();
      expect(source.calls[0].signal.aborted).toBe(true);
      source.calls[0].resolve("alice");
      await pending;
      expect(hasAsyncData("/me")).toBe(false);
    }
  });

  it("飞行期间别的键失效:预取不受影响,结果照常写回", async () => {
    const source = deferredLoad<string>();
    const pending = prefetchAsyncData("/me", source.load);
    invalidateAsyncData("/orders");
    expect(source.calls[0].signal.aborted).toBe(false);
    expect(pendingPrefetch("/me")).toBe(pending);
    source.calls[0].resolve("alice");
    await pending;
    expect(readAsyncData("/me")).toBe("alice");
  });
});

describe("async-data-cache 预取:并发、失败与调用方信号", () => {
  it("同一个键并发预取只加载一次,返回同一个 Promise", async () => {
    const source = deferredLoad<string>();
    const first = prefetchAsyncData("/forms", source.load);
    const second = prefetchAsyncData("/forms", source.load);
    expect(second).toBe(first);
    expect(source.load).toHaveBeenCalledTimes(1);
    source.calls[0].resolve("v1");
    await first;
    expect(readAsyncData("/forms")).toBe("v1");
  });

  it("失败(含同步抛错)被吞掉,不写缓存;之后可以再预取", async () => {
    await expect(prefetchAsyncData("/fail", async () => Promise.reject(new Error("503")))).resolves.toBeUndefined();
    await expect(
      prefetchAsyncData("/fail", () => {
        throw new Error("boom");
      }),
    ).resolves.toBeUndefined();
    expect(hasAsyncData("/fail")).toBe(false);
    await prefetchAsyncData("/fail", async () => "ok");
    expect(readAsyncData("/fail")).toBe("ok");
  });

  it("调用方信号:已中止则不加载;飞行中中止则连带中止 load 的信号且不写回", async () => {
    const load = vi.fn(async () => "x");
    await prefetchAsyncData("/a", load, { signal: AbortSignal.abort() });
    expect(load).not.toHaveBeenCalled();
    const caller = new AbortController();
    const source = deferredLoad<string>();
    const pending = prefetchAsyncData("/b", source.load, { signal: caller.signal });
    caller.abort();
    expect(source.calls[0].signal.aborted).toBe(true);
    source.calls[0].resolve("late");
    await pending;
    expect(hasAsyncData("/b")).toBe(false);
  });

  it("服务端空操作:不调用 load", async () => {
    vi.stubGlobal("window", undefined);
    const load = vi.fn(async () => "x");
    await prefetchAsyncData("/server", load);
    vi.stubGlobal("window", {});
    expect(load).not.toHaveBeenCalled();
    expect(hasAsyncData("/server")).toBe(false);
  });
});

describe("async-data-cache 预取:让出键", () => {
  it("调用方信号中止时立即让出键:不理会信号、永不结算的 load 也挂不住它", async () => {
    const caller = new AbortController();
    const stuck = vi.fn(() => new Promise<string>(() => undefined));
    const pending = prefetchAsyncData("/stuck", stuck, { signal: caller.signal });
    expect(pendingPrefetch("/stuck")).toBe(pending);
    caller.abort();
    expect(pendingPrefetch("/stuck")).toBeNull();
    await expect(pending).resolves.toBeUndefined();
    await prefetchAsyncData("/stuck", async () => "ok");
    expect(readAsyncData("/stuck")).toBe("ok");
  });

  it("清空同样让出键,在途 Promise 随即 resolve", async () => {
    const pending = prefetchAsyncData("/hang", () => new Promise<string>(() => undefined));
    clearAsyncDataCache({ refetch: false });
    expect(pendingPrefetch("/hang")).toBeNull();
    await expect(pending).resolves.toBeUndefined();
  });

  it("同键写穿中止在途预取并让出键;{ refetch: false } 随事件带给订阅者", async () => {
    const source = deferredLoad<string>();
    const listener = vi.fn();
    const off = subscribeAsyncData(listener);
    const pending = prefetchAsyncData("/written", source.load);
    replaceAsyncData("/written", "saved", { refetch: false });
    off();
    expect(source.calls[0].signal.aborted).toBe(true);
    expect(pendingPrefetch("/written")).toBeNull();
    source.calls[0].resolve("stale");
    await expect(pending).resolves.toBeUndefined();
    expect(readAsyncData("/written")).toBe("saved");
    expect(listener).toHaveBeenCalledWith({ kind: "replace", key: "/written", refetch: false });
  });
});

describe("async-data-cache 服务端安全", () => {
  it("没有 window 时写入 / 失效 / 清空 / 写穿都是空操作", () => {
    put("/kept", 1);
    const listener = vi.fn();
    const off = subscribeAsyncData(listener);
    const before = asyncDataGeneration("/kept");
    vi.stubGlobal("window", undefined);
    put("/server", 2);
    replaceAsyncData("/server-replace", 3);
    invalidateAsyncData("/kept");
    clearAsyncDataCache();
    vi.stubGlobal("window", {});
    off();
    expect(hasAsyncData("/server")).toBe(false);
    expect(hasAsyncData("/server-replace")).toBe(false);
    expect(hasAsyncData("/kept")).toBe(true);
    expect(asyncDataGeneration("/kept")).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });
});

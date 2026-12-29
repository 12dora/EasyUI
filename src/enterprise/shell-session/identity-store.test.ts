// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";

import { createShellIdentityStore } from "./identity-store";
import type { EnterpriseShellSessionIdentity } from "./types";

interface TestIdentity extends EnterpriseShellSessionIdentity {
  name: string;
  permissions: Set<string>;
}

const KEY = "test.shell.identity";

function identity(overrides: Partial<TestIdentity> = {}): TestIdentity {
  return { accountId: "acc-1", name: "张三", mustChangePassword: false, permissionRequestUrl: null, tableDensity: "compact", rowSpacing: "compact", permissions: new Set(["a"]), ...overrides };
}

function parse(raw: unknown): TestIdentity | null {
  if (typeof raw !== "object" || raw === null) return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.accountId !== "string" || typeof record.name !== "string" || !Array.isArray(record.permissions)) return null;
  return identity({ accountId: record.accountId, name: record.name, permissions: new Set(record.permissions as string[]), tableDensity: record.tableDensity === "comfortable" ? "comfortable" : "compact" });
}

function createStore() {
  const onAccountSwitch = vi.fn();
  const onSessionCleared = vi.fn();
  const store = createShellIdentityStore<TestIdentity>({ storageKey: KEY, storageVersion: 2, parse, onAccountSwitch, onSessionCleared });
  return { store, onAccountSwitch, onSessionCleared };
}

afterEach(() => window.sessionStorage.clear());

describe("createShellIdentityStore", () => {
  it("写入后同标签页的新存储实例能按语言读回(Set 经快照往返)", () => {
    createStore().store.write("zh-CN", identity({ tableDensity: "comfortable" }));
    const { store } = createStore();
    expect(store.read("zh-CN")).toMatchObject({ name: "张三", tableDensity: "comfortable" });
    expect(store.read("zh-CN")?.permissions.has("a")).toBe(true);
    expect(store.read("en")).toBeNull();
  });

  it("强制改密的身份只进内存,不落快照", () => {
    const { store } = createStore();
    store.write("zh-CN", identity({ mustChangePassword: true }));
    expect(store.read("zh-CN")?.mustChangePassword).toBe(true);
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
  });

  it("损坏或版本不符的快照:损坏的清掉,版本不符的忽略", () => {
    window.sessionStorage.setItem(KEY, "{not json");
    expect(createStore().store.read("zh-CN")).toBeNull();
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
    window.sessionStorage.setItem(KEY, JSON.stringify({ v: 1, locale: "zh-CN", identity: { accountId: "x", name: "y", permissions: [] } }));
    expect(createStore().store.read("zh-CN")).toBeNull();
    window.sessionStorage.setItem(KEY, JSON.stringify({ v: 2, locale: "zh-CN", identity: { accountId: 1 } }));
    expect(createStore().store.read("zh-CN")).toBeNull();
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
  });

});

describe("createShellIdentityStore 会话生命周期", () => {
  it("换账号:代数加一并通知订阅者、调用 onAccountSwitch", () => {
    const { store, onAccountSwitch } = createStore();
    const listener = vi.fn();
    store.subscribe(listener);
    store.write("zh-CN", identity());
    expect(store.generation()).toBe(0);
    store.write("zh-CN", identity({ accountId: "acc-2" }));
    expect(store.generation()).toBe(1);
    expect(onAccountSwitch).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("clear:代数加一、清快照、调用 onSessionCleared", () => {
    const { store, onSessionCleared } = createStore();
    store.write("zh-CN", identity());
    store.clear();
    expect(store.generation()).toBe(1);
    expect(store.read("zh-CN")).toBeNull();
    expect(onSessionCleared).toHaveBeenCalledTimes(1);
  });

  it("registerReset:换账号与清空都按登记顺序调用,注销后不再调用;一个抛错不拦后面的", async () => {
    const { store } = createStore();
    const calls: string[] = [];
    const failing = store.registerReset(() => { throw new Error("boom"); });
    const unregister = store.registerReset((reason) => calls.push(reason));
    const errors: unknown[] = [];
    const original = globalThis.queueMicrotask;
    globalThis.queueMicrotask = (run) => { try { run(); } catch (cause) { errors.push(cause); } };
    try {
      store.write("zh-CN", identity());
      expect(calls).toEqual([]);
      store.write("zh-CN", identity({ accountId: "acc-2" }));
      store.clear();
    } finally {
      globalThis.queueMicrotask = original;
    }
    expect(calls).toEqual(["account-switch", "session-cleared"]);
    expect(errors).toHaveLength(2);
    expect(store.read("zh-CN")).toBeNull();
    failing();
    unregister();
    store.clear();
    expect(calls).toHaveLength(2);
  });

  it("patchPreference 只补当前会话:代数、语言、账号不符一律丢弃", () => {
    const { store } = createStore();
    store.write("zh-CN", identity());
    store.patchPreference({ locale: "zh-CN", accountId: "acc-1", generation: 5 }, "rowSpacing", "comfortable");
    expect(store.read("zh-CN")?.rowSpacing).toBe("compact");
    store.patchPreference({ locale: "en", accountId: "acc-1", generation: 0 }, "rowSpacing", "comfortable");
    expect(store.read("zh-CN")?.rowSpacing).toBe("compact");
    store.patchPreference({ locale: "zh-CN", accountId: "acc-1", generation: 0 }, "rowSpacing", "comfortable");
    expect(store.read("zh-CN")?.rowSpacing).toBe("comfortable");
  });

  it("patchPreference 也补个人外观三项(一次一个键),快照里能读回", () => {
    const { store } = createStore();
    store.write("zh-CN", identity());
    const target = { locale: "zh-CN", accountId: "acc-1", generation: 0 };
    store.patchPreference(target, "theme", "navy");
    store.patchPreference(target, "accent", null);
    store.patchPreference(target, "colorScheme", "system");
    expect(store.read("zh-CN")).toMatchObject({ theme: "navy", accent: null, colorScheme: "system", rowSpacing: "compact" });
    const stored = JSON.parse(window.sessionStorage.getItem(KEY) ?? "{}") as { identity?: Record<string, unknown> };
    expect(stored.identity).toMatchObject({ theme: "navy", accent: null, colorScheme: "system" });
  });

  it("会话失效期间错误上报不带账号,确认后恢复", () => {
    const { store } = createStore();
    store.write("zh-CN", identity());
    expect(store.reportAccountId("zh-CN")).toBe("acc-1");
    store.markSessionEnded();
    expect(store.reportAccountId("zh-CN")).toBeNull();
    store.confirmSession();
    expect(store.reportAccountId("zh-CN")).toBe("acc-1");
  });
});

describe("createShellIdentityStore 身份就绪绑定与静默丢弃", () => {
  it("bindIdentity:每个账号每个会话代数只绑一次;换账号与清空后重新绑定;一个抛错不拦后面的", () => {
    const { store } = createStore();
    const bound: string[] = [];
    const failing = store.registerBind(() => { throw new Error("boom"); });
    const unregister = store.registerBind((value) => bound.push(value.accountId));
    const errors: unknown[] = [];
    const original = globalThis.queueMicrotask;
    globalThis.queueMicrotask = (run) => { try { run(); } catch (cause) { errors.push(cause); } };
    try {
      store.bindIdentity(identity());
      store.bindIdentity(identity());
      store.write("zh-CN", identity());
      store.bindIdentity(identity());
      store.write("zh-CN", identity({ accountId: "acc-2" }));
      store.bindIdentity(identity({ accountId: "acc-2" }));
      store.clear();
      store.write("zh-CN", identity({ accountId: "acc-2" }));
      store.bindIdentity(identity({ accountId: "acc-2" }));
    } finally {
      globalThis.queueMicrotask = original;
    }
    expect(bound).toEqual(["acc-1", "acc-2", "acc-2"]);
    expect(errors).toHaveLength(3);
    failing();
    unregister();
    store.clear();
    store.bindIdentity(identity());
    expect(bound).toHaveLength(3);
  });

  it("forget:静默丢掉快照(不回调、不重置、不通知),随后的写入是首次写入", () => {
    createStore().store.write("zh-CN", identity());
    const { store, onAccountSwitch, onSessionCleared } = createStore();
    const listener = vi.fn();
    const reset = vi.fn();
    store.subscribe(listener);
    store.registerReset(reset);
    expect(store.read("zh-CN")?.accountId).toBe("acc-1");
    expect(store.forget()).toBe(true);
    expect(store.read("zh-CN")).toBeNull();
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
    expect(listener).not.toHaveBeenCalled();
    store.write("zh-CN", identity({ accountId: "acc-2" }));
    expect(store.generation()).toBe(0);
    expect(onAccountSwitch).not.toHaveBeenCalled();
    expect(onSessionCleared).not.toHaveBeenCalled();
    expect(reset).not.toHaveBeenCalled();
  });

  it("forget:本页已写入或已绑定过身份时什么也不做(真实换人仍走换人重置)", () => {
    const written = createStore().store;
    written.write("zh-CN", identity());
    expect(written.forget()).toBe(false);
    expect(written.read("zh-CN")?.accountId).toBe("acc-1");
    const { store } = createStore();
    store.bindIdentity(store.read("zh-CN") ?? identity());
    expect(store.forget()).toBe(false);
    expect(store.read("zh-CN")?.accountId).toBe("acc-1");
  });

  it("forget:clear 之后本页重新算作未用过身份,外来快照可再次静默丢弃", () => {
    const { store, onAccountSwitch } = createStore();
    store.write("zh-CN", identity());
    store.clear();
    createStore().store.write("zh-CN", identity({ accountId: "acc-2" }));
    expect(store.read("zh-CN")?.accountId).toBe("acc-2");
    expect(store.forget()).toBe(true);
    store.write("zh-CN", identity({ accountId: "acc-3" }));
    expect(onAccountSwitch).not.toHaveBeenCalled();
  });
});

describe("createShellIdentityStore 绑定的边界", () => {
  it("没有 window(服务端渲染共用的模块级存储):不绑定、不丢弃", () => {
    const { store } = createStore();
    const bind = vi.fn();
    store.registerBind(bind);
    vi.stubGlobal("window", undefined);
    try {
      store.bindIdentity(identity());
      expect(store.forget()).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
    expect(bind).not.toHaveBeenCalled();
    store.bindIdentity(identity());
    expect(bind).toHaveBeenCalledTimes(1);
  });

  it("晚于当前账号登记的绑定:立即为已绑定的最新身份补跑一次;会话清空后登记不补跑", () => {
    const { store } = createStore();
    store.write("zh-CN", identity());
    store.bindIdentity(identity());
    store.bindIdentity(identity({ name: "改名" }));
    const late = vi.fn();
    store.registerBind(late);
    expect(late).toHaveBeenCalledTimes(1);
    expect(late.mock.calls[0]?.[0]).toMatchObject({ accountId: "acc-1", name: "改名" });
    store.bindIdentity(identity());
    expect(late).toHaveBeenCalledTimes(1);
    store.clear();
    const afterClear = vi.fn();
    store.registerBind(afterClear);
    expect(afterClear).not.toHaveBeenCalled();
  });
});

describe("createShellIdentityStore 会话落定与偏好确认", () => {
  it("sessionSettled:按账号记录,订阅者收到通知;换人与 clear 使记录作废", () => {
    const { store } = createStore();
    const listener = vi.fn();
    store.subscribe(listener);
    store.write("zh-CN", identity());
    expect(store.sessionSettled("acc-1")).toBe(false);
    listener.mockClear();
    store.markSessionSettled("acc-1");
    expect(store.sessionSettled("acc-1")).toBe(true);
    expect(store.sessionSettled("acc-2")).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    store.markSessionSettled("acc-1");
    expect(listener).toHaveBeenCalledTimes(1);
    store.write("zh-CN", identity({ accountId: "acc-2" }));
    expect(store.sessionSettled("acc-1")).toBe(false);
    expect(store.sessionSettled("acc-2")).toBe(false);
    store.markSessionSettled("acc-2");
    store.clear();
    expect(store.sessionSettled("acc-2")).toBe(false);
  });

  it("换界面语言(同一账号):落定与偏好确认记录作废,重新等 /auth/session", () => {
    const { store } = createStore();
    store.write("zh-CN", identity());
    store.markSessionSettled("acc-1");
    expect([store.sessionSettled("acc-1"), store.preferencesConfirmed("acc-1")]).toEqual([true, true]);
    store.write("en", identity());
    expect([store.sessionSettled("acc-1"), store.preferencesConfirmed("acc-1")]).toEqual([false, false]);
    store.markSessionSettled("acc-1");
    expect([store.sessionSettled("acc-1"), store.preferencesConfirmed("acc-1")]).toEqual([true, true]);
  });

  it("不可达只放开等待,不确认偏好", () => {
    const { store } = createStore();
    store.write("zh-CN", identity());
    store.markSessionUnreachable("acc-1");
    expect([store.sessionSettled("acc-1"), store.preferencesConfirmed("acc-1")]).toEqual([true, false]);
  });

  it("同标签页快照:确认之后写下的视为已确认;确认之前写下的不算", () => {
    const first = createStore().store;
    first.write("zh-CN", identity());
    const second = createStore().store;
    second.read("zh-CN");
    expect(second.preferencesConfirmed("acc-1")).toBe(false);
    second.markSessionSettled("acc-1");
    const third = createStore().store;
    expect(third.read("zh-CN")).not.toBeNull();
    expect(third.preferencesConfirmed("acc-1")).toBe(true);
    expect(third.sessionSettled("acc-1")).toBe(false);
    third.write("zh-CN", identity({ name: "改名" }));
    expect(third.preferencesConfirmed("acc-1")).toBe(true);
    third.write("zh-CN", identity({ accountId: "acc-2" }));
    expect(third.preferencesConfirmed("acc-2")).toBe(false);
  });
});

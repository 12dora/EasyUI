// @vitest-environment happy-dom
/**
 * 用户风险：演示身份存错 / 读错会让讲解者看到别的岗位的导航与数据；存储里残留旧键或被禁用时
 * 必须回落默认身份而不是崩溃；跨标签页切换必须被察觉，否则本页仍画着旧身份。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { createDemoIdentity, type DemoRoleInfo } from "./identity";

type Role = "sales" | "manager" | "finance";

const ROLES: readonly DemoRoleInfo<Role>[] = [
  { key: "sales", label: "业务员", description: "华东一组 · 王小明" },
  { key: "manager", label: "销售主管" },
  { key: "finance", label: "财务" },
];

const KEY = "test.demo.role";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  };
}

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("current", () => {
  it("无存储值时回落默认身份", () => {
    const identity = createDemoIdentity({ storageKey: KEY, roles: ROLES, defaultRole: "sales" });
    expect(identity.current()).toBe("sales");
  });

  it("存储中是无效值（旧身份键）时回落默认身份", () => {
    window.localStorage.setItem(KEY, "legacy_role");
    const identity = createDemoIdentity({ storageKey: KEY, roles: ROLES, defaultRole: "sales" });
    expect(identity.current()).toBe("sales");
  });

  it("存储中是有效值时读出该身份（默认用 localStorage）", () => {
    window.localStorage.setItem(KEY, "finance");
    const identity = createDemoIdentity({ storageKey: KEY, roles: ROLES, defaultRole: "sales" });
    expect(identity.current()).toBe("finance");
  });

  it("可注入自定义存储", () => {
    const storage = memoryStorage({ [KEY]: "manager" });
    const identity = createDemoIdentity({ storageKey: KEY, roles: ROLES, defaultRole: "sales", storage });
    expect(identity.current()).toBe("manager");
  });

  it("读存储抛错时回落默认身份", () => {
    const storage = { getItem: () => { throw new Error("denied"); }, setItem: () => undefined };
    const identity = createDemoIdentity({ storageKey: KEY, roles: ROLES, defaultRole: "sales", storage });
    expect(identity.current()).toBe("sales");
  });
});

describe("set / subscribe", () => {
  it("写存储并派发默认事件名 `${storageKey}:changed`，subscribe 收到新身份", () => {
    const identity = createDemoIdentity({ storageKey: KEY, roles: ROLES, defaultRole: "sales" });
    const seen: unknown[] = [];
    const onEvent = (event: Event) => seen.push((event as CustomEvent).detail);
    window.addEventListener(`${KEY}:changed`, onEvent);
    const listener = vi.fn();
    const unsubscribe = identity.subscribe(listener);

    identity.set("manager");

    expect(window.localStorage.getItem(KEY)).toBe("manager");
    expect(identity.current()).toBe("manager");
    expect(seen).toEqual(["manager"]);
    expect(listener).toHaveBeenCalledWith("manager");

    unsubscribe();
    identity.set("finance");
    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener(`${KEY}:changed`, onEvent);
  });

  it("可自定义事件名", () => {
    const identity = createDemoIdentity({ storageKey: KEY, eventName: "host:demo-role-changed", roles: ROLES, defaultRole: "sales" });
    const onEvent = vi.fn();
    window.addEventListener("host:demo-role-changed", onEvent);
    identity.set("finance");
    expect(onEvent).toHaveBeenCalledTimes(1);
    window.removeEventListener("host:demo-role-changed", onEvent);
  });

  it("其他标签页写入同一键时通知当前身份；别的键不通知", () => {
    const identity = createDemoIdentity({ storageKey: KEY, roles: ROLES, defaultRole: "sales" });
    const listener = vi.fn();
    const unsubscribe = identity.subscribe(listener);

    window.dispatchEvent(new StorageEvent("storage", { key: "other.key", newValue: "x" }));
    expect(listener).not.toHaveBeenCalled();

    window.localStorage.setItem(KEY, "finance");
    window.dispatchEvent(new StorageEvent("storage", { key: KEY, newValue: "finance" }));
    expect(listener).toHaveBeenLastCalledWith("finance");

    window.localStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    expect(listener).toHaveBeenLastCalledWith("sales");
    unsubscribe();
  });

  it("写存储抛错时不崩溃，本页仍切到新身份并广播", () => {
    const storage = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
    const identity = createDemoIdentity({ storageKey: KEY, roles: ROLES, defaultRole: "sales", storage });
    const listener = vi.fn();
    const unsubscribe = identity.subscribe(listener);

    expect(() => identity.set("manager")).not.toThrow();
    expect(identity.current()).toBe("manager");
    expect(listener).toHaveBeenCalledWith("manager");
    unsubscribe();
  });
});

describe("reset", () => {
  it("删掉存储键、回到默认身份并通知本页", () => {
    const identity = createDemoIdentity({ storageKey: KEY, roles: ROLES, defaultRole: "sales" });
    identity.set("finance");
    const listener = vi.fn();
    const unsubscribe = identity.subscribe(listener);

    identity.reset();

    expect(window.localStorage.getItem(KEY)).toBeNull();
    expect(identity.current()).toBe("sales");
    expect(listener).toHaveBeenLastCalledWith("sales");
    unsubscribe();
  });

  it("清掉写存储失败时记在内存里的身份", () => {
    const storage = { getItem: () => null, setItem: () => { throw new Error("quota"); }, removeItem: () => undefined };
    const identity = createDemoIdentity({ storageKey: KEY, roles: ROLES, defaultRole: "sales", storage });
    identity.set("manager");
    expect(identity.current()).toBe("manager");
    identity.reset();
    expect(identity.current()).toBe("sales");
  });

  it("注入的存储没有 removeItem 时写回默认身份", () => {
    const storage = memoryStorage({ [KEY]: "finance" });
    const identity = createDemoIdentity({ storageKey: KEY, roles: ROLES, defaultRole: "sales", storage });
    identity.reset();
    expect(storage.getItem(KEY)).toBe("sales");
    expect(identity.current()).toBe("sales");
  });

  it("删除抛错时不崩溃", () => {
    const storage = { getItem: () => null, setItem: () => undefined, removeItem: () => { throw new Error("denied"); } };
    const identity = createDemoIdentity({ storageKey: KEY, roles: ROLES, defaultRole: "sales", storage });
    expect(() => identity.reset()).not.toThrow();
  });

  it("暴露 storageKey 供跨标签页监听过滤", () => {
    const identity = createDemoIdentity({ storageKey: KEY, roles: ROLES, defaultRole: "sales" });
    expect(identity.storageKey).toBe(KEY);
  });
});

describe("info", () => {
  it("默认取当前身份；未知键回落默认身份条目", () => {
    window.localStorage.setItem(KEY, "manager");
    const identity = createDemoIdentity({ storageKey: KEY, roles: ROLES, defaultRole: "sales" });
    expect(identity.info().label).toBe("销售主管");
    expect(identity.info("sales").description).toBe("华东一组 · 王小明");
    expect(identity.info("ghost" as Role).key).toBe("sales");
  });

  it("目录里没有默认身份时合成条目，不返回 undefined", () => {
    const identity = createDemoIdentity<Role>({ storageKey: KEY, roles: [], defaultRole: "sales" });
    expect(identity.info()).toEqual({ key: "sales", label: "sales" });
  });

  it("暴露 roles 与 defaultRole", () => {
    const identity = createDemoIdentity({ storageKey: KEY, roles: ROLES, defaultRole: "finance" });
    expect(identity.roles).toBe(ROLES);
    expect(identity.defaultRole).toBe("finance");
  });
});

/**
 * 用户风险:停用的应用先弹出「申请权限」(申请了也批不下来)、零授权引导页在申请地址到达前空着出现、
 * 本地超管被「应用已停用」挡在修复入口外,或者考试 / 打印框架关掉的判定仍在拦人。
 */
import { describe, expect, it } from "vitest";

import { defaultIsAppAccessBlocked, enterpriseAppAccessBlockedState, enterpriseIdentityBadge, resolveShellGate, type EnterpriseShellGateInput } from "./shell-gate";
import type { EnterpriseShellSessionIdentity } from "./types";

interface TestIdentity extends EnterpriseShellSessionIdentity {
  name: string;
  email: string | null;
  avatarUrl: string | null;
  appAccessState: string;
  isLocalSuperadmin: boolean;
  permissions: ReadonlySet<string>;
}

function identity(overrides: Partial<TestIdentity> = {}): TestIdentity {
  return {
    accountId: "u1",
    mustChangePassword: false,
    permissionRequestUrl: "https://example.com/apply",
    tableDensity: "compact",
    rowSpacing: "compact",
    name: "王小明",
    email: "alice@example.com",
    avatarUrl: null,
    appAccessState: "active",
    isLocalSuperadmin: false,
    permissions: new Set(["orders.view"]),
    ...overrides,
  };
}

function input(value: TestIdentity | null, extra: Partial<EnterpriseShellGateInput<TestIdentity>> = {}): EnterpriseShellGateInput<TestIdentity> {
  return { identity: value, permissionUrlPending: false, unavailable: null, ...extra };
}

const unavailable = { cause: new Error("offline"), retry: () => Promise.resolve() };
const hasBusinessAccess = (value: TestIdentity) => value.permissions.has("orders.view");

describe("resolveShellGate", () => {
  it("没有身份:不可达画整页,否则骨架", () => {
    expect(resolveShellGate(input(null, { unavailable }))).toEqual({ kind: "unavailable", unavailable });
    expect(resolveShellGate(input(null))).toEqual({ kind: "pending" });
  });

  it("关掉不可达判定后按骨架画", () => {
    expect(resolveShellGate(input(null, { unavailable }), { gates: { unavailable: false } })).toEqual({ kind: "pending" });
  });

  it("应用停用排在引导页之前,也不等 /auth/session", () => {
    const value = identity({ appAccessState: "disabled", permissions: new Set(), permissionRequestUrl: null });
    const gate = resolveShellGate(input(value, { permissionUrlPending: true }), { hasBusinessAccess });
    expect(gate).toEqual({ kind: "appDisabled", identity: value, appAccessState: "disabled" });
  });

  it("接入凭据失效画对应状态;其它非 active 值按停用", () => {
    expect(resolveShellGate(input(identity({ appAccessState: "credential_invalid" })))).toMatchObject({ kind: "appDisabled", appAccessState: "credential_invalid" });
    expect(resolveShellGate(input(identity({ appAccessState: "suspended" })))).toMatchObject({ kind: "appDisabled", appAccessState: "disabled" });
  });

  it("本地超管不被应用级拦截挡住", () => {
    expect(resolveShellGate(input(identity({ appAccessState: "disabled", isLocalSuperadmin: true })))).toMatchObject({ kind: "ready" });
  });

  it("关掉应用级判定、或宿主自定判定", () => {
    const value = identity({ appAccessState: "disabled" });
    expect(resolveShellGate(input(value), { gates: { appDisabled: false } })).toMatchObject({ kind: "ready" });
    expect(resolveShellGate(input(identity()), { isAppAccessBlocked: () => true })).toMatchObject({ kind: "appDisabled", appAccessState: "disabled" });
    expect(resolveShellGate(input(value), { isAppAccessBlocked: () => false })).toMatchObject({ kind: "ready" });
  });

  it("强制改密只在身份可见(已在改密页)时成立,且先于引导页", () => {
    const value = identity({ mustChangePassword: true, permissions: new Set() });
    expect(resolveShellGate(input(value), { hasBusinessAccess })).toEqual({ kind: "passwordChangeRequired", identity: value });
    // 改密页之外会话已扣下身份:仍是骨架,不画改密。
    expect(resolveShellGate(input(null), { hasBusinessAccess })).toEqual({ kind: "pending" });
  });

  it("应用停用先于强制改密", () => {
    expect(resolveShellGate(input(identity({ mustChangePassword: true, appAccessState: "disabled" })))).toMatchObject({ kind: "appDisabled" });
  });

  it("关掉改密判定后继续往下判", () => {
    expect(resolveShellGate(input(identity({ mustChangePassword: true })), { gates: { passwordChange: false } })).toMatchObject({ kind: "ready" });
  });

  it("零授权:申请地址未到且会话在途时骨架,否则引导页", () => {
    const none = identity({ permissions: new Set(), permissionRequestUrl: null });
    expect(resolveShellGate(input(none, { permissionUrlPending: true }), { hasBusinessAccess })).toEqual({ kind: "pending" });
    expect(resolveShellGate(input(none), { hasBusinessAccess })).toEqual({ kind: "onboarding", identity: none });
    const withUrl = identity({ permissions: new Set() });
    expect(resolveShellGate(input(withUrl, { permissionUrlPending: true }), { hasBusinessAccess })).toEqual({ kind: "onboarding", identity: withUrl });
  });

  it("有业务权限直接放行,不等 /auth/session", () => {
    const value = identity({ permissionRequestUrl: null });
    expect(resolveShellGate(input(value, { permissionUrlPending: true }), { hasBusinessAccess })).toEqual({ kind: "ready", identity: value });
  });

  it("关掉引导判定、或没给业务权限判定时不拦零授权", () => {
    const none = identity({ permissions: new Set() });
    expect(resolveShellGate(input(none), { hasBusinessAccess, gates: { onboarding: false } })).toMatchObject({ kind: "ready" });
    expect(resolveShellGate(input(none))).toMatchObject({ kind: "ready" });
  });
});

describe("身份门辅助函数", () => {
  it("缺省拦截:字段缺失视同 active", () => {
    expect(defaultIsAppAccessBlocked({})).toBe(false);
    expect(defaultIsAppAccessBlocked({ appAccessState: null })).toBe(false);
    expect(defaultIsAppAccessBlocked({ appAccessState: "disabled" })).toBe(true);
    expect(defaultIsAppAccessBlocked({ appAccessState: "disabled", isLocalSuperadmin: true })).toBe(false);
    expect(enterpriseAppAccessBlockedState({})).toBe("disabled");
  });

  it("徽章:邮箱与姓名相同时不重复,缺姓名回落到邮箱", () => {
    expect(enterpriseIdentityBadge({ name: "王小明", email: "alice@example.com", avatarUrl: "/a.png" })).toEqual({ displayName: "王小明", secondaryLabel: "alice@example.com", avatarUrl: "/a.png" });
    expect(enterpriseIdentityBadge({ name: "alice@example.com", email: "alice@example.com" })).toEqual({ displayName: "alice@example.com", secondaryLabel: undefined, avatarUrl: null });
    expect(enterpriseIdentityBadge({ email: "alice@example.com" })).toEqual({ displayName: "alice@example.com", secondaryLabel: undefined, avatarUrl: null });
  });
});

describe("resolveShellGate · 外网拒绝", () => {
  const block = { kind: "remote-access-denied" as const, cause: new Error("403") };

  it("外网拒绝排在最前:盖过不可达、停用与引导", () => {
    expect(resolveShellGate(input(null, { publicZone: block, unavailable }))).toEqual({ kind: "publicZone", publicZone: block });
    expect(resolveShellGate(input(identity({ appAccessState: "disabled" }), { publicZone: block }))).toEqual({ kind: "publicZone", publicZone: block });
  });

  it("没有外网拒绝(null 或没给)时判定不变", () => {
    expect(resolveShellGate(input(identity(), { publicZone: null })).kind).toBe("ready");
    expect(resolveShellGate(input(null, { unavailable })).kind).toBe("unavailable");
  });
});

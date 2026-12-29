import { describe, expect, it } from "vitest";

import { reconcileShellIdentity, sameShellIdentity, sameValue, serializeShellIdentity, withSettledSession } from "./reconcile";
import type { EnterpriseShellSessionIdentity } from "./types";

interface TestIdentity extends EnterpriseShellSessionIdentity {
  name: string;
  permissions: Set<string>;
}

function identity(overrides: Partial<TestIdentity> = {}): TestIdentity {
  return {
    accountId: "acc-1",
    name: "王小明",
    mustChangePassword: false,
    permissionRequestUrl: null,
    tableDensity: "compact",
    rowSpacing: "compact",
    permissions: new Set(["app.read"]),
    ...overrides,
  };
}

describe("reconcileShellIdentity", () => {
  it("没有快照或换了账号:整份替换", () => {
    const fresh = identity({ accountId: "acc-2" });
    expect(reconcileShellIdentity(null, fresh)).toBe(fresh);
    expect(reconcileShellIdentity(identity({ tableDensity: "comfortable" }), fresh)).toBe(fresh);
  });

  it("同一账号、会话未落地:沿用快照的偏好与申请地址", () => {
    const cached = identity({ tableDensity: "comfortable", rowSpacing: "comfortable", permissionRequestUrl: "https://example.com/apply" });
    const next = reconcileShellIdentity(cached, identity({ name: "新名字" }));
    expect(next).toMatchObject({ name: "新名字", tableDensity: "comfortable", rowSpacing: "comfortable", permissionRequestUrl: "https://example.com/apply" });
  });

  it("同一账号、会话未落地:个人外观三项也沿用快照;快照没有的不盖掉实时值", () => {
    const cached = identity({ theme: "navy", accent: null, colorScheme: "dark" });
    expect(reconcileShellIdentity(cached, identity({ theme: "site", accent: "site", colorScheme: "site" }))).toMatchObject({ theme: "navy", accent: null, colorScheme: "dark" });
    const fresh = identity({ theme: "jade" });
    const next = reconcileShellIdentity(identity(), fresh);
    expect(next.theme).toBe("jade");
    expect("accent" in next).toBe(false);
  });

  it("实时身份带了申请地址时以它为准", () => {
    const cached = identity({ permissionRequestUrl: "https://example.com/old" });
    const next = reconcileShellIdentity(cached, identity({ permissionRequestUrl: "https://example.com/new" }));
    expect(next.permissionRequestUrl).toBe("https://example.com/new");
  });

  it("会话已落地:答复是权威,null 也不被快照顶回", () => {
    const cached = identity({ permissionRequestUrl: "https://example.com/apply", tableDensity: "comfortable" });
    const fresh = identity();
    expect(reconcileShellIdentity(cached, fresh, true)).toBe(fresh);
  });
});

describe("withSettledSession", () => {
  it("把 /auth/session 的三项补进身份", () => {
    const next = withSettledSession(identity(), { permissionRequestUrl: "https://example.com/a", tableDensity: "comfortable", rowSpacing: "comfortable" });
    expect(next).toMatchObject({ permissionRequestUrl: "https://example.com/a", tableDensity: "comfortable", rowSpacing: "comfortable", name: "王小明" });
  });

  it("答复带了外观三项就覆盖;没带(老后端)保留身份里的值", () => {
    const base = { permissionRequestUrl: null, tableDensity: "compact" as const, rowSpacing: "compact" as const };
    const settled = withSettledSession(identity({ theme: "navy" }), { ...base, theme: "site", accent: "rouge", colorScheme: "system" });
    expect(settled).toMatchObject({ theme: "site", accent: "rouge", colorScheme: "system" });
    const legacy = withSettledSession(identity({ theme: "navy", colorScheme: "dark" }), base);
    expect(legacy).toMatchObject({ theme: "navy", colorScheme: "dark" });
    expect("accent" in legacy).toBe(false);
  });

  it("万/亿换算:答复带了就覆盖(含 false),没带保留", () => {
    const base = { permissionRequestUrl: null, tableDensity: "compact" as const, rowSpacing: "compact" as const };
    expect(withSettledSession(identity({ amountScale: true }), { ...base, amountScale: false }).amountScale).toBe(false);
    expect(withSettledSession(identity({ amountScale: false }), base).amountScale).toBe(false);
    expect("amountScale" in withSettledSession(identity(), base)).toBe(false);
  });

  it("重量换算:与万/亿换算各存各的,答复带了就覆盖(含 false),没带保留", () => {
    const base = { permissionRequestUrl: null, tableDensity: "compact" as const, rowSpacing: "compact" as const };
    expect(withSettledSession(identity({ weightScale: true }), { ...base, weightScale: false }).weightScale).toBe(false);
    expect(withSettledSession(identity({ weightScale: false, amountScale: true }), base)).toMatchObject({ weightScale: false, amountScale: true });
    expect("weightScale" in withSettledSession(identity(), base)).toBe(false);
  });
});

describe("sameValue / sameShellIdentity", () => {
  it("Set 无序比较,数组有序,对象逐键", () => {
    expect(sameValue(new Set(["a", "b"]), new Set(["b", "a"]))).toBe(true);
    expect(sameValue(["a", "b"], ["b", "a"])).toBe(false);
    expect(sameValue({ a: 1, b: { c: [1] } }, { a: 1, b: { c: [1] } })).toBe(true);
    expect(sameValue({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    expect(sameValue(null, {})).toBe(false);
    expect(sameValue(new Set(), [])).toBe(false);
  });

  it("权限集合或任一字段变化都算不同", () => {
    expect(sameShellIdentity(identity(), identity())).toBe(true);
    expect(sameShellIdentity(identity(), identity({ permissions: new Set(["app.write"]) }))).toBe(false);
    expect(sameShellIdentity(identity(), identity({ rowSpacing: "comfortable" }))).toBe(false);
  });
});

describe("serializeShellIdentity", () => {
  it("顶层 Set 转数组,其余原样", () => {
    expect(serializeShellIdentity(identity())).toMatchObject({ permissions: ["app.read"], name: "王小明" });
  });
});

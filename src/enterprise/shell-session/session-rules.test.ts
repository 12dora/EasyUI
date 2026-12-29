import { describe, expect, it } from "vitest";

import { defaultIsShellAuthError, defaultShellLoginHref, forcedPasswordRedirect, identityValidationFresh, onboardingReady, shouldReloadForCredentialChange } from "./session-rules";

describe("defaultShellLoginHref", () => {
  it("带语言段与编码后的 next", () => {
    expect(defaultShellLoginHref({ locale: "zh-CN", next: "/zh-CN/app/orders?page=2" })).toBe("/zh-CN/login?next=%2Fzh-CN%2Fapp%2Forders%3Fpage%3D2");
    expect(defaultShellLoginHref({ locale: "", next: "/app" })).toBe("/login?next=%2Fapp");
  });
});

describe("forcedPasswordRedirect", () => {
  const target = "/zh-CN/app/settings/security/password";
  it("要求改密且不在改密页才拦", () => {
    expect(forcedPasswordRedirect({ mustChangePassword: true }, "/zh-CN/app", target)).toBe(target);
    expect(forcedPasswordRedirect({ mustChangePassword: true }, target, target)).toBeNull();
    expect(forcedPasswordRedirect({ mustChangePassword: false }, "/zh-CN/app", target)).toBeNull();
    expect(forcedPasswordRedirect(null, "/zh-CN/app", target)).toBeNull();
  });
});

describe("onboardingReady", () => {
  it("会话在途且没有地址时不画", () => {
    expect(onboardingReady({ permissionRequestUrl: null }, true)).toBe(false);
    expect(onboardingReady({ permissionRequestUrl: "https://example.com/apply" }, true)).toBe(true);
    expect(onboardingReady({ permissionRequestUrl: null }, false)).toBe(true);
  });
});

describe("shouldReloadForCredentialChange", () => {
  const key = "app.token";
  const event = (oldValue: string | null, newValue: string | null, eventKey: string | null = key) => ({ key: eventKey, oldValue, newValue });
  it("any:换人或登出都重载;无关键与未变化不重载", () => {
    expect(shouldReloadForCredentialChange(event("a", "b"), key, "any")).toBe(true);
    expect(shouldReloadForCredentialChange(event("a", null), key, "any")).toBe(true);
    expect(shouldReloadForCredentialChange(event("a", "a"), key, "any")).toBe(false);
    expect(shouldReloadForCredentialChange(event("a", "b", "other"), key, "any")).toBe(false);
  });
  it("account-switch:只在换成另一个非空凭据时重载;ignore 从不重载", () => {
    expect(shouldReloadForCredentialChange(event("a", "b"), key, "account-switch")).toBe(true);
    expect(shouldReloadForCredentialChange(event("a", null), key, "account-switch")).toBe(false);
    expect(shouldReloadForCredentialChange(event("a", "b"), key, "ignore")).toBe(false);
  });
});

describe("identityValidationFresh", () => {
  it("有效期内为真;过期、缺失或时间戳在未来为假", () => {
    expect(identityValidationFresh(1000, 60_000, 30_000)).toBe(true);
    expect(identityValidationFresh(1000, 60_000, 61_000)).toBe(false);
    expect(identityValidationFresh(undefined, 60_000, 1000)).toBe(false);
    expect(identityValidationFresh(5000, 60_000, 1000)).toBe(false);
  });
});

describe("defaultIsShellAuthError", () => {
  it("只认 status 401", () => {
    expect(defaultIsShellAuthError({ status: 401 })).toBe(true);
    expect(defaultIsShellAuthError({ status: 503 })).toBe(false);
    expect(defaultIsShellAuthError(new Error("401"))).toBe(false);
  });
});

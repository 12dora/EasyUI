/**
 * 外壳会话的几条判定规则(纯函数)。
 */

import { localeHref } from "../../url/locale-href";
import type { EnterpriseCredentialChangePolicy, EnterpriseShellSessionIdentity } from "./types";

/** 强制改密页的缺省路径(不含语言段)。 */
export const ENTERPRISE_PASSWORD_PATH = "/app/settings/security/password";

/** 被踢回登录页的缺省地址:`/<locale>/login?next=<当前路径>`。 */
export function defaultShellLoginHref({ locale, next }: { locale: string; next: string }): string {
  return localeHref(locale, `/login?next=${encodeURIComponent(next)}`);
}

/** 强制改密的拦截:身份要求改密且不在改密页时,返回要跳去的地址;否则 null。 */
export function forcedPasswordRedirect(identity: Pick<EnterpriseShellSessionIdentity, "mustChangePassword"> | null, pathname: string, target: string): string | null {
  return identity?.mustChangePassword === true && pathname !== target ? target : null;
}

/**
 * 零授权引导页能不能画:它的全部内容就是申请地址,所以这是唯一等 `/auth/session` 的画面;
 * 有业务权限的人早在几行之前就拿到外壳了。
 */
export function onboardingReady(identity: Pick<EnterpriseShellSessionIdentity, "permissionRequestUrl">, permissionUrlPending: boolean): boolean {
  return !permissionUrlPending || identity.permissionRequestUrl !== null;
}

/**
 * 别的标签页改了凭据:要不要整页重载。
 * `any`:换成另一个非空值(那边换了人)或清空(那边登出)都重载 —— 本页还画着旧用户的外壳。
 * `account-switch`:只在换成另一个非空值时重载;登出交给下一次 401 的复查判定。
 */
export function shouldReloadForCredentialChange(
  event: { key: string | null; oldValue: string | null; newValue: string | null },
  storageKey: string,
  policy: EnterpriseCredentialChangePolicy,
): boolean {
  if (policy === "ignore" || event.key !== storageKey || event.newValue === event.oldValue) return false;
  return policy === "any" || Boolean(event.newValue);
}

/**
 * 服务端确认过的身份是否仍在有效期内:有效期内首屏不重取。
 * 时间戳在未来说明两端时钟不一致,不能当作「刚确认过」的证据。
 */
export function identityValidationFresh(validatedAt: number | null | undefined, ttlMs: number, now: number = Date.now()): boolean {
  if (typeof validatedAt !== "number" || !Number.isFinite(validatedAt)) return false;
  const age = now - validatedAt;
  return age >= 0 && age < ttlMs;
}

/** 缺省的凭据失效判定:错误对象带 `status: 401`(平台层 `ApiError` 一类)。 */
export function defaultIsShellAuthError(cause: unknown): boolean {
  return typeof cause === "object" && cause !== null && (cause as { status?: unknown }).status === 401;
}

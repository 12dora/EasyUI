/**
 * 静默身份复查(机制 2)的纯逻辑层 —— 解析与消息归一,不碰 DOM。
 *
 * 后端契约:`GET {apiBase}/auth/oidc/authorize?silent=1` 带 `prompt=none` 走一圈 Authentik,
 * 回调最终落在宿主前端页 `/login/oidc-silent`,把结果放在 hash 里:
 *
 *   #outcome=authenticated&token=<jwt>&account=<accountId>
 *   #outcome=logged_out&kind=<provider error>
 *   #outcome=error&kind=<flow error kind>
 *
 * DOM / iframe 那一半在 `identity-check-controller.tsx`。
 */

/** postMessage 的 `type` 常量:父窗口只认这一个值(外加同源校验)。 */
export const IDENTITY_CHECK_MESSAGE_TYPE = "easy-enterprise:identity-check";

/** hash / 消息本身不合契约(缺 outcome、authenticated 却没 token/account)。 */
export const IDENTITY_CHECK_MALFORMED_KIND = "malformed";
/** 上游给了 kind 但不是可识别的短标识 —— 不保留不可信原文。 */
export const IDENTITY_CHECK_UNKNOWN_KIND = "unknown";
/** 超时:iframe 在 timeoutMs 内没有回消息。 */
export const IDENTITY_CHECK_TIMEOUT_KIND = "timeout";
/** 复查未启用(`enabled=false`)时 `runCheck()` 的返回,宿主据此走原有 401 UI。 */
export const IDENTITY_CHECK_DISABLED_KIND = "disabled";

/** 一次静默复查的结论。`kind` 永远是归一化后的短标识,不含上游原文。 */
export type IdentityCheckOutcome =
  | { outcome: "authenticated"; token: string; accountId: string }
  | { outcome: "logged_out"; kind: string }
  | { outcome: "error"; kind: string };

/** 子页 → 父窗口的 postMessage 负载。 */
export type IdentityCheckMessage = IdentityCheckOutcome & { type: typeof IDENTITY_CHECK_MESSAGE_TYPE };

// kind 是上游(Authentik / 宿主后端)给的字符串,可能被写进日志或界面,
// 因此只接受短标识形态,其余一律归一成 unknown —— 与 normalizeEnterpriseOidcError 同口径。
const KIND_PATTERN = /^[a-z0-9][a-z0-9_.:-]{0,63}$/;

function normalizeKind(value: unknown): string {
  if (typeof value !== "string") return IDENTITY_CHECK_UNKNOWN_KIND;
  const kind = value.trim().toLowerCase();
  return KIND_PATTERN.test(kind) ? kind : IDENTITY_CHECK_UNKNOWN_KIND;
}

function trimmed(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** 把任意来源(hash / postMessage)的原始字段归一成结论;契约违例一律降级为 error,不静默放行。 */
export function normalizeIdentityCheckOutcome(raw: { outcome: unknown; token?: unknown; accountId?: unknown; kind?: unknown }): IdentityCheckOutcome {
  const outcome = trimmed(raw.outcome).toLowerCase();
  if (outcome === "authenticated") {
    const token = trimmed(raw.token);
    const accountId = trimmed(raw.accountId);
    if (!token || !accountId) return { outcome: "error", kind: IDENTITY_CHECK_MALFORMED_KIND };
    return { outcome: "authenticated", token, accountId };
  }
  if (outcome === "logged_out") return { outcome: "logged_out", kind: normalizeKind(raw.kind) };
  if (outcome === "error") return { outcome: "error", kind: normalizeKind(raw.kind) };
  return { outcome: "error", kind: IDENTITY_CHECK_MALFORMED_KIND };
}

/** 解析 `/login/oidc-silent` 的 hash。未知/缺失 outcome → error(malformed);多余参数忽略。 */
export function parseSilentIdentityResult(hash: string): IdentityCheckOutcome {
  const fragment = hash.startsWith("#") ? hash.slice(1) : hash;
  const params = new URLSearchParams(fragment);
  return normalizeIdentityCheckOutcome({
    outcome: params.get("outcome"),
    token: params.get("token"),
    accountId: params.get("account"),
    kind: params.get("kind"),
  });
}

export function buildIdentityCheckMessage(result: IdentityCheckOutcome): IdentityCheckMessage {
  return { type: IDENTITY_CHECK_MESSAGE_TYPE, ...result };
}

/** 读一条 message 事件的 data:type 不对(或不是对象)返回 null,由调用方继续等下一条。 */
export function readIdentityCheckMessage(data: unknown): IdentityCheckOutcome | null {
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  if (record.type !== IDENTITY_CHECK_MESSAGE_TYPE) return null;
  return normalizeIdentityCheckOutcome({ outcome: record.outcome, token: record.token, accountId: record.accountId, kind: record.kind });
}

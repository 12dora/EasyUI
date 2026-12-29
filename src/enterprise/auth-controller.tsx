"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { PublicZone } from "../public-zone/context";
import { toast } from "../toast";
import { announceLoginError, loginError, secondFactorMethods, type EnterpriseLoginFeedback } from "./auth-controller-feedback";
import { buildLoginNotice, isOidcLoginEnabled, isUnsupportedPasskeyPane, loginBlockedReason, useEnterpriseOidcStatus, useUnsupportedPasskeyWarning } from "./auth-controller-hooks";
import { resolveWorkAccountHint } from "./login-local-copy";
import { EnterprisePublicZoneLogin } from "./auth-public-zone";
import { EnterpriseCredentialLoginSurface, type EnterpriseCredentialLoginLabels, type EnterpriseSecondFactorMethod } from "./auth-surfaces";
import { isWebAuthnAvailable, parseRequestOptions, serializeCredential, type SerializedPublicKeyCredential } from "./webauthn";

export interface EnterpriseOidcStatus {
  enabled: boolean;
  authorizePath: string;
  endSessionUrl?: string | null;
  /** 静默身份复查(机制 2)的授权入口,相对 apiBase;后端未启用该机制时为空。 */
  silentAuthorizePath?: string | null;
  /** RP-initiated logout 的准备端点,相对 apiBase;后端没给就按 `authorizePath` 推(见 ./logout.ts)。 */
  endSessionPath?: string | null;
  /**
   * 本地账号登录是否可用(宿主 `*_LOCAL_AUTH_MODE` 为 `disabled` 时后端给 false)。
   * 缺省按 true 处理,兼容尚未下发该字段的旧后端;只有显式 false 才隐藏本地登录。
   */
  localLoginEnabled?: boolean;
  /**
   * 本地登录只是管理员应急(break-glass)入口时为 true;登录卡据此把收起入口写成「管理员应急登录」。
   * 缺省按 false 处理,兼容尚未下发该字段的旧后端。
   */
  localLoginEmergency?: boolean;
}

export interface EnterpriseLoginResult { mustChangePassword?: boolean; }
/**
 * `mapLoginError` 的对象形式:`message` 是要给用户看的文案;`resetChallenge: true` 表示服务端已丢弃待验证的登录
 * (二次验证挑战过期 / 不存在),控制器清空验证码、退出验证码一步,回到口令一步重新提交(用户名与口令保留)。
 */
export interface EnterpriseLoginErrorMapping { message: string; resetChallenge?: boolean; }
export interface EnterpriseLoginAdapter {
  loadOidcStatus(): Promise<EnterpriseOidcStatus>;
  passwordLogin(values: { username: string; password: string; totpCode?: string }): Promise<EnterpriseLoginResult>;
  beginPasskeyLogin(username: string, password: string): Promise<{ options: unknown; stateToken: string }>;
  completePasskeyLogin(username: string, password: string, stateToken: string, credential: SerializedPublicKeyCredential): Promise<EnterpriseLoginResult>;
  startOidcLogin(status: EnterpriseOidcStatus, target: string): void;
  /**
   * 宿主自有错误 DTO → 文案的前置映射;返回 null/undefined 时回落共享分类。
   * 返回字符串 = 文案;返回 `{ message, resetChallenge: true }` 时另外让控制器回到口令一步
   * (二次验证挑战已过期,继续停在验证码一步只会反复失败)。
   */
  mapLoginError?(error: unknown): string | EnterpriseLoginErrorMapping | null;
}

export interface EnterpriseLoginControllerLabels extends EnterpriseCredentialLoginLabels {
  usernameRequired: string;
  passwordRequired: string;
  totpRequired: string;
  invalidCredentials: string;
  invalidTotp: string;
  unknownError: string;
  passkeyCancelled: string;
  passkeyFailed: string;
  oidcErrorTitle: string;
  oidcErrorUnknown: string;
  oidcLoading: string;
  oidcLoadFailed: string;
  oidcRetry: string;
  oidcErrors: Record<EnterpriseOidcErrorKind, string>;
}

export const ENTERPRISE_OIDC_ERROR_KINDS = ["access_denied", "not_configured", "state_mismatch", "missing_code", "unreachable", "invalid_response", "invalid_token", "inactive_user", "identity_binding_conflict"] as const;
export type EnterpriseOidcErrorKind = (typeof ENTERPRISE_OIDC_ERROR_KINDS)[number];
export interface EnterpriseOidcErrorInput { kind?: string | null; detail?: string | null; }
export interface EnterpriseOidcError { kind: EnterpriseOidcErrorKind | "unknown"; detailProvided: boolean; }

/** Normalize callback query values without retaining untrusted kind/detail text. */
export function normalizeEnterpriseOidcError(input?: EnterpriseOidcErrorInput | null): EnterpriseOidcError | null {
  const rawKind = input?.kind?.trim().toLowerCase();
  if (!rawKind) return null;
  const kind = ENTERPRISE_OIDC_ERROR_KINDS.find((candidate) => candidate === rawKind) ?? "unknown";
  return { kind, detailProvided: Boolean(input?.detail?.trim()) };
}

export function buildEnterpriseOidcErrorNotice(input: EnterpriseOidcErrorInput | null | undefined, labels: Pick<EnterpriseLoginControllerLabels, "oidcErrorTitle" | "oidcErrorUnknown" | "oidcErrors">): { title: string; message: string } | null {
  const error = normalizeEnterpriseOidcError(input);
  if (!error) return null;
  return { title: labels.oidcErrorTitle, message: error.kind === "unknown" ? labels.oidcErrorUnknown : labels.oidcErrors[error.kind] };
}

export type EnterpriseLoginErrorChannel = "inline" | "hint" | "toast";
export interface EnterpriseLoginErrorReport { channel: EnterpriseLoginErrorChannel; message: string; }

/**
 * 登录失败反馈契约 —— 密码、TOTP 与 Passkey 共用同一套语义, 一次失败只播报一次:
 *
 * - `inline` 凭据错误(用户名/密码错、TOTP 错): 用户要在原地改输入, 所以只留贴着
 *   表单的 InlineNotice(tone=error → role=alert), 不再叠加同文 toast。
 * - `toast`  系统错误(网络中断、上游 5xx 等与本次输入无关的后台故障): 走全局
 *   toast(error variant 不自动消失, 可手动关闭), 表单内不重复渲染。
 * - `hint`   用户取消 Passkey: 这不是失败, 只用 InlineNotice(tone=info →
 *   role=status)轻提示, 不发 toast、不用 alert 打断读屏。
 *
 * 宿主可通过 `feedbackMode="toast"` 强制所有失败走 toast;
 * 默认 `auto` 保留上述分流契约。
 */
export type EnterpriseFeedbackMode = "auto" | "toast";

export { reportLoginError } from "./auth-controller-feedback";

export interface EnterpriseLoginCredentialProps {
  adapter: EnterpriseLoginAdapter;
  labels: EnterpriseLoginControllerLabels;
  target: string;
  oidcTarget?: string;
  changePasswordTarget: string;
  navigate: (href: string) => void;
  oidcError?: EnterpriseOidcErrorInput | null;
  successNotice?: string | null;
  /** `toast` = 宿主 toast-only 策略;默认 `auto` 保持主应用 inline 凭据错误。 */
  feedbackMode?: EnterpriseFeedbackMode;
  /** 透传给 `EnterpriseCredentialLoginSurface`;缺省 `enterprise-login-page`。 */
  testId?: string;
  /**
   * 展开本地账号区(「管理员应急登录」等),如应急书签 `/auth/local/`。是响应式的:为 true 时(挂载时,或之后变成 true 的那一刻)
   * 本该收起的本地区直接展开,与用户点开收起入口完全相同(表单挂载即聚焦用户名);变回 false 不收回已展开的表单。
   * 读取登录方式期间仍是占位,本地登录未启用(`hidden`)时无效。缺省 false。宿主不要再用 MutationObserver 去点收起入口。
   */
  expandLocal?: boolean;
}

/**
 * 外网模式(opt-in,见 `docs/enterprise.md` §4.4):不给 `zone` 时与以前完全相同。
 * `zone="public"` 时永不画账号 / 工作账号表单:钉钉内 `renderDingTalkLanding()`,钉钉外「请在钉钉中打开」;
 * `zone={null}`(区域还没读到)画占位;`zone="internal"` 照常画登录卡。
 */
export type EnterpriseLoginZoneProps =
  | { zone?: undefined; renderDingTalkLanding?: undefined; isInDingTalk?: undefined }
  | { zone: PublicZone | null; renderDingTalkLanding: () => ReactNode; isInDingTalk?: () => boolean };

export type EnterpriseLoginControllerProps = EnterpriseLoginCredentialProps & EnterpriseLoginZoneProps;

/** Complete credential/OIDC/second-factor controller and surface shared by all hosts; `zone="public"` switches to the DingTalk-only branch. */
export function EnterpriseLoginController(props: EnterpriseLoginControllerProps) {
  if (props.zone !== undefined && props.zone !== "internal") {
    return <EnterprisePublicZoneLogin zone={props.zone} renderDingTalkLanding={props.renderDingTalkLanding} isInDingTalk={props.isInDingTalk} testId={props.testId} />;
  }
  return <CredentialLoginController {...props} />;
}

function CredentialLoginController({ adapter, labels, target, oidcTarget, changePasswordTarget, navigate, oidcError, successNotice, feedbackMode = "auto", testId, expandLocal = false }: EnterpriseLoginCredentialProps) {
  const [username, setUsername] = useState(""); const [password, setPassword] = useState(""); const [totpCode, setTotpCode] = useState("");
  const [methods, setMethods] = useState<EnterpriseSecondFactorMethod[] | null>(null); const [activeMethod, setActiveMethod] = useState<EnterpriseSecondFactorMethod>("totp");
  const [busy, setBusy] = useState(false); const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [feedback, setFeedback] = useState<EnterpriseLoginFeedback | null>(null);
  // 本次失败是否为通用凭据错误:不看用户名(不泄露账号是否存在),工作账号可用时一律给「工作账号请点…」指引。
  const [credentialFailed, setCredentialFailed] = useState(false);
  const { oidc, localLogin, retryOidc, expandLocalLogin } = useEnterpriseOidcStatus(adapter, feedbackMode, labels.oidcLoadFailed, expandLocal);
  const oidcEnabled = isOidcLoginEnabled(oidc);
  const workAccountHint = oidcEnabled ? resolveWorkAccountHint(labels) : undefined;
  useOidcErrorToast(feedbackMode, labels, oidcError);
  useUnsupportedPasskeyWarning(isUnsupportedPasskeyPane(feedbackMode, methods, activeMethod), labels.passkeyUnsupported);
  const blockedReason = loginBlockedReason({ username, password, totpCode, methods, activeMethod }, labels);
  const announce = (reason: unknown) => {
    // 服务端已丢弃待验证的登录:回到口令一步(保留用户名 / 口令,清掉验证码与第二因素状态)。
    if (announceLoginError(reason, { adapter, labels, feedbackMode, setFeedback, workAccountHint })) { setMethods(null); setActiveMethod("totp"); setTotpCode(""); }
  };
  const finishLogin = (result: EnterpriseLoginResult) => navigate(result.mustChangePassword ? changePasswordTarget : target);
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); if (blockedReason || localLogin !== "visible") return; setBusy(true); setFeedback(null); setCredentialFailed(false); try { const result = await adapter.passwordLogin({ username, password, ...(methods && totpCode ? { totpCode } : {}) }); finishLogin(result); } catch (reason) { const nextMethods = secondFactorMethods(reason); if (nextMethods) { setMethods(nextMethods); setActiveMethod(nextMethods[0]); } else { announce(reason); setCredentialFailed(loginError(reason, labels) === labels.invalidCredentials); } } finally { setBusy(false); } }
  async function passkeyLogin() {
    if (localLogin !== "visible") return;
    if (!isWebAuthnAvailable()) {
      // Toast mode already warned on pane entry; avoid a second channel here.
      if (feedbackMode === "toast") return;
      setFeedback({ tone: "error", message: labels.passkeyFailed });
      return;
    }
    setPasskeyBusy(true); setFeedback(null); setCredentialFailed(false);
    try {
      const begin = await adapter.beginPasskeyLogin(username, password);
      const credential = await navigator.credentials.get({ publicKey: parseRequestOptions(begin.options) });
      if (!credential) throw new DOMException("credential request returned null", "NotAllowedError");
      finishLogin(await adapter.completePasskeyLogin(username, password, begin.stateToken, serializeCredential(credential as PublicKeyCredential)));
    } catch (reason) { announce(reason); } finally { setPasskeyBusy(false); }
  }
  const oidcNotice = feedbackMode === "toast" ? null : buildEnterpriseOidcErrorNotice(oidcError, labels);
  const notice = buildLoginNotice(feedback, oidcNotice, successNotice);
  const localLoginHint = credentialFailed && feedback?.tone === "error" ? workAccountHint : undefined;
  // passkeyError 不再重复渲染 notice 的同一句话 —— 两处同文会让读屏播报两次。
  return <EnterpriseCredentialLoginSurface labels={labels} username={username} password={password} totpCode={totpCode} oidcEnabled={oidcEnabled} oidcState={oidc.phase} busy={busy} blockedReason={blockedReason} secondFactorMethods={methods} activeMethod={activeMethod} passkeyBusy={passkeyBusy} passkeySupported={isWebAuthnAvailable()} notice={notice} feedbackMode={feedbackMode} localLogin={localLogin} localLoginEmergency={oidc.value?.localLoginEmergency === true} localLoginHint={localLoginHint} onLocalLoginExpand={expandLocalLogin} onUsernameChange={setUsername} onPasswordChange={setPassword} onTotpCodeChange={setTotpCode} onMethodChange={(method) => { setActiveMethod(method); setFeedback(null); }} onOidcRetry={retryOidc} onOidcLogin={() => { if (oidcEnabled && oidc.value) adapter.startOidcLogin(oidc.value, oidcTarget ?? target); }} onPasskeyLogin={passkeyLogin} onSubmit={submit} testId={testId} />;
}

/** toast 模式下 OIDC 回调错误走 toast,表单内不再渲染。 */
function useOidcErrorToast(feedbackMode: EnterpriseFeedbackMode, labels: EnterpriseLoginControllerLabels, oidcError: EnterpriseOidcErrorInput | null | undefined) {
  useEffect(() => {
    if (feedbackMode !== "toast") return;
    const notice = buildEnterpriseOidcErrorNotice(oidcError, labels);
    if (notice) toast.error(notice.message);
  }, [feedbackMode, labels, oidcError]);
}

export function completeEnterprisePasswordChange({ clearLocalSession, clearAuthMethod, navigate, loginTarget }: { clearLocalSession: () => void; clearAuthMethod: () => void; navigate: (href: string) => void; loginTarget: string }) {
  clearLocalSession();
  clearAuthMethod();
  navigate(loginTarget);
}

export interface EnterpriseOidcCompleteLabels { processing: string; missingTitle: string; missingDescription: string; back: string; }
export function EnterpriseOidcCompleteController({ labels, defaultTarget, persistToken, rememberOidc, navigate, renderBackLink, testId = "oidc-complete-page" }: { labels: EnterpriseOidcCompleteLabels; defaultTarget: string; persistToken: (token: string) => void; rememberOidc: () => void; navigate: (href: string) => void; renderBackLink: (label: string) => ReactNode; /** 卡片测试标识;缺省 `oidc-complete-page`。 */ testId?: string }) {
  const [missing, setMissing] = useState(false);
  const handled = useRef(false);
  useEffect(() => { const timer = window.setTimeout(() => { if (handled.current) return; handled.current = true; const fragment = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : window.location.hash; const params = new URLSearchParams(fragment); const token = params.get("token")?.trim(); if (!token) { setMissing(true); return; } persistToken(token); rememberOidc(); window.history.replaceState(null, "", window.location.pathname + window.location.search); navigate(safeInternalTarget(params.get("next"), defaultTarget)); }, 0); return () => window.clearTimeout(timer); }, [defaultTarget, navigate, persistToken, rememberOidc]);
  return <main className="flex min-h-[80dvh] items-center justify-center px-4 py-16"><div className="w-full max-w-sm rounded-[var(--radius-surface,0.5rem)] border border-hairline bg-paper p-8 text-center shadow-card" data-test-id={testId}>{missing ? <><h1 className="text-section-title font-semibold text-ink">{labels.missingTitle}</h1><p className="mt-2 text-body leading-5 text-ink-soft">{labels.missingDescription}</p><div className="mt-5">{renderBackLink(labels.back)}</div></> : <><span className="mx-auto mb-4 block h-5 w-5 animate-spin rounded-full border-2 border-ink/20 border-t-ink" aria-hidden="true"/><p className="text-body-plus font-medium text-ink">{labels.processing}</p></>}</div></main>;
}

export function safeInternalTarget(value: string | null, fallback: string): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\u0000-\u001f\u007f]/.test(value)) return fallback;
  return value;
}

// 退出登录(含 RP-initiated logout 的 end-session 表单)见 ./logout.ts。

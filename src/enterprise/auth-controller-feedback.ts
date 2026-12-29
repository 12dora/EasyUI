import { toast } from "../toast";
import type { EnterpriseFeedbackMode, EnterpriseLoginAdapter, EnterpriseLoginControllerLabels, EnterpriseLoginErrorMapping, EnterpriseLoginErrorReport } from "./auth-controller";
import type { EnterpriseSecondFactorMethod } from "./auth-surfaces";
import { isWebAuthnCancelled } from "./webauthn";

/** 登录失败的分类与播报;契约说明见 ./auth-controller.tsx 的 `EnterpriseFeedbackMode`。 */
export function reportLoginError(error: unknown, labels: EnterpriseLoginControllerLabels, feedbackMode: EnterpriseFeedbackMode = "auto"): EnterpriseLoginErrorReport {
  if (isWebAuthnCancelled(error)) return { channel: "hint", message: labels.passkeyCancelled };
  const message = loginError(error, labels);
  if (feedbackMode === "toast") return { channel: "toast", message };
  return { channel: message === labels.unknownError ? "toast" : "inline", message };
}

export type EnterpriseLoginFeedback = { tone: "error" | "info"; message: string };

export interface LoginErrorAnnouncer {
  adapter: EnterpriseLoginAdapter;
  labels: EnterpriseLoginControllerLabels;
  feedbackMode: EnterpriseFeedbackMode;
  setFeedback: (feedback: EnterpriseLoginFeedback | null) => void;
  /** 工作账号可用时的「请用工作账号」指引;只在 toast 模式下并入凭据错误的 toast(inline 模式由登录卡渲染)。 */
  workAccountHint?: string;
}

/** 凭据错误的 toast 追加一行指引;其它错误(网络 / 5xx / 取消)原样。 */
function toastMessage(reason: unknown, message: string, labels: EnterpriseLoginControllerLabels, hint: string | undefined): string {
  if (!hint || loginError(reason, labels) !== labels.invalidCredentials) return message;
  const ending = /[。.!?！？]$/.test(message) ? "" : /[\u3400-\u9fff]/.test(message) ? "。" : ".";
  return `${message}${ending} ${hint}`;
}

/** 宿主映射的文案:toast 模式走 toast,否则 inline;返回是否要重置二次验证挑战。 */
function announceMapped(mapped: string | EnterpriseLoginErrorMapping, feedbackMode: EnterpriseFeedbackMode, setFeedback: LoginErrorAnnouncer["setFeedback"]): boolean {
  const { message, resetChallenge = false } = typeof mapped === "string" ? { message: mapped } : mapped;
  if (feedbackMode === "toast") { setFeedback(null); toast.error(message); } else setFeedback({ tone: "error", message });
  return resetChallenge;
}

/**
 * 单一分发点: 每次登录失败只落到 inline / hint / toast 三者之一。
 * 返回 true = 宿主映射要求重置二次验证挑战(`{ resetChallenge: true }`),调用方回到口令一步。
 */
export function announceLoginError(reason: unknown, { adapter, labels, feedbackMode, setFeedback, workAccountHint }: LoginErrorAnnouncer): boolean {
  const mapped = adapter.mapLoginError?.(reason);
  if (mapped) return announceMapped(mapped, feedbackMode, setFeedback);
  const report = reportLoginError(reason, labels, feedbackMode);
  if (report.channel === "toast") { setFeedback(null); toast.error(feedbackMode === "toast" ? toastMessage(reason, report.message, labels, workAccountHint) : report.message); return false; }
  if (report.channel === "hint" && feedbackMode === "toast") { setFeedback(null); toast.info(report.message); return false; }
  setFeedback({ tone: report.channel === "hint" ? "info" : "error", message: report.message });
  return false;
}

type LoginErrorRecord = { status?: unknown; detail?: unknown; message?: unknown };

function asErrorRecord(error: unknown): LoginErrorRecord | null {
  return error && typeof error === "object" ? error as LoginErrorRecord : null;
}

/** 401 或宿主抛出的 AuthenticationRequiredError 才可能是二次验证挑战。 */
function isAuthenticationChallenge(error: unknown, record: LoginErrorRecord): boolean {
  return record.status === 401 || (error instanceof Error && error.name === "AuthenticationRequiredError");
}

export function secondFactorMethods(error: unknown): EnterpriseSecondFactorMethod[] | null {
  const record = asErrorRecord(error);
  if (!record || !isAuthenticationChallenge(error, record)) return null;
  if (record.detail === "REQUIRE_TOTP" || record.message === "REQUIRE_TOTP") return ["totp"];
  return structuredSecondFactorMethods(record.detail);
}

/** 结构化挑战 `{ code: "REQUIRE_SECOND_FACTOR", methods }`;方法列表为空时回落 TOTP。 */
function structuredSecondFactorMethods(raw: unknown): EnterpriseSecondFactorMethod[] | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const detail = raw as { code?: unknown; methods?: unknown };
  if (detail.code !== "REQUIRE_SECOND_FACTOR") return null;
  const listed = Array.isArray(detail.methods) ? detail.methods : [];
  const methods = (["totp", "passkey"] as const).filter((method) => listed.includes(method));
  return methods.length ? [...methods] : ["totp"];
}

const INVALID_CREDENTIAL_MESSAGES = new Set(["invalid username or password", "用户名或密码错误"]);
const INVALID_TOTP_MESSAGES = new Set(["totp code is invalid", "totp 验证码错误", "验证码错误"]);

export function loginError(error: unknown, labels: EnterpriseLoginControllerLabels): string {
  for (const candidate of loginErrorCandidates(error)) {
    const normalized = candidate.trim().toLowerCase();
    if (INVALID_CREDENTIAL_MESSAGES.has(normalized)) return labels.invalidCredentials;
    if (INVALID_TOTP_MESSAGES.has(normalized)) return labels.invalidTotp;
  }
  return labels.unknownError;
}

/**
 * 宿主 API 层可能把 Error.message 归一成通用文案(如「请求失败，请稍后重试」),
 * 后端原始文案挂在 error.detail 上——分类须优先读 detail,message 仅作回退。
 */
function loginErrorCandidates(error: unknown): string[] {
  const record = error && typeof error === "object" ? (error as { detail?: unknown }) : null;
  const detail = record && typeof record.detail === "string" ? record.detail : null;
  const message = error instanceof Error && error.message.trim() ? error.message : null;
  return [detail, message].filter((candidate): candidate is string => Boolean(candidate));
}

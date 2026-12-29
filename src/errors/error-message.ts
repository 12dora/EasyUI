import { toast, type ToastOptions } from "../toast";
import { defaultLabelsOf } from "../label-locale";
import { ERROR_MESSAGE_LABEL_CATALOG } from "./error-message-labels";
import { describeErrorProblem, readErrorInfo, type ErrorInfo, type ReadErrorOptions } from "./error-info";

/**
 * 错误 → 用户文案。库不内置任何文案: 宿主定义一次 {@link ErrorCopy}(`createErrorMessages`),
 * 页面按需覆盖个别错误码。
 */
export interface ErrorCopy {
  /** 必填兜底文案: 什么都认不出时显示。 */
  fallback: string;
  /** 业务错误码 → 文案(最高优先级); 精确匹配失败后再按大小写不敏感匹配。 */
  known?: Readonly<Record<string, string>>;
  /** HTTP 状态 → 文案; 没有精确项的 5xx 回退到 `500`(504 且配了 timeout 时除外)。 */
  status?: Readonly<Partial<Record<number, string>>>;
  network?: string;
  /** 超时(含状态 408 / 504)。 */
  timeout?: string;
  /**
   * 是否展示服务端文案(无 known / status 文案时):
   * `"4xx"`(默认)只在 4xx 或无状态码的业务错误展示, 5xx 的内部信息不外露; `"always"` / `"never"`。
   */
  serverMessage?: "4xx" | "never" | "always";
  /** 默认 false: `Error.message` 不当服务端文案; 见 {@link ReadErrorOptions.trustErrorMessage}。 */
  trustErrorMessage?: boolean;
  /** 自定义错误读取扩展(见 {@link ReadErrorOptions.read}), `errorMessageOf` / `toastError` 都会应用。 */
  read?: ReadErrorOptions["read"];
  /** 覆盖「是不是服务端文案」的内置判断(见 {@link ReadErrorOptions.isServerCopy}), `errorMessageOf` / `toastError` 都会应用。 */
  isServerCopy?: ReadErrorOptions["isServerCopy"];
}

function infoOf(cause: unknown, copy: ErrorCopy): ErrorInfo {
  return readErrorInfo(cause, { read: copy.read, trustErrorMessage: copy.trustErrorMessage, isServerCopy: copy.isServerCopy });
}

function present(text: string | undefined | null): string | null {
  return text !== undefined && text !== null && text.trim() !== "" ? text : null;
}

function knownCopy(info: ErrorInfo, copy: ErrorCopy): string | null {
  const { known } = copy;
  if (!known || info.code === null) return null;
  if (Object.prototype.hasOwnProperty.call(known, info.code)) return present(known[info.code]);
  const lower = info.code.toLowerCase();
  const hit = Object.keys(known).find((key) => key.toLowerCase() === lower);
  return hit === undefined ? null : present(known[hit]);
}

function isTimeoutStatus(status: number | null): boolean {
  return status === 408 || status === 504;
}

function statusCopy(info: ErrorInfo, copy: ErrorCopy): string | null {
  const table = copy.status;
  if (!table || info.status === null) return null;
  const exact = present(table[info.status]);
  if (exact !== null) return exact;
  // 504 这类超时状态若配了 timeout 文案, 说「请求超时」比笼统的「服务异常」准确
  const generic5xx = info.status >= 500 && !(isTimeoutStatus(info.status) && present(copy.timeout) !== null);
  return generic5xx ? present(table[500]) : null;
}

function serverCopy(info: ErrorInfo, copy: ErrorCopy): string | null {
  const policy = copy.serverMessage ?? "4xx";
  if (info.message === null || policy === "never") return null;
  if (policy === "always") return info.message;
  const clientSide = info.status === null || (info.status >= 400 && info.status < 500);
  return clientSide ? info.message : null;
}

/**
 * 带逐项校验问题的回包: 服务端整句(`info.message`)或第一条能拼出整句的问题(「请填写「产品属性」」),
 * 排在 status 文案前 —— 状态码说不出是哪一项, 宿主给 422 / 400 配的通用句不该盖掉它。
 * 同服务端文案的展示策略(`serverMessage`, 缺省只在 4xx / 无状态时展示)。
 */
function problemCopy(info: ErrorInfo, copy: ErrorCopy): string | null {
  if (info.problems.length === 0) return null;
  const sentence = info.message ?? info.problems.map(describeErrorProblem).find((text) => text !== null) ?? null;
  return sentence === null ? null : serverCopy({ ...info, message: sentence }, copy);
}

function transportCopy(info: ErrorInfo, copy: ErrorCopy): string | null {
  if (info.kind === "network") return present(copy.network);
  const timedOut = info.kind === "timeout" || isTimeoutStatus(info.status);
  return timedOut ? present(copy.timeout) : null;
}

function messageFromInfo(info: ErrorInfo, copy: ErrorCopy): string {
  if (info.kind === "aborted") return "";
  return (
    knownCopy(info, copy) ??
    problemCopy(info, copy) ??
    statusCopy(info, copy) ??
    serverCopy(info, copy) ??
    transportCopy(info, copy) ??
    copy.fallback
  );
}

/**
 * 优先级: known[code] > 带 `problems` 的回包里的服务端整句 / 拼出的整句 > status[status] > 服务端文案(按 serverMessage) > network / timeout > fallback。
 * 主动取消(AbortError)返回 `""` —— 那不是失败, 不该提示。
 */
export function errorMessageOf(cause: unknown, copy: ErrorCopy): string {
  return messageFromInfo(infoOf(cause, copy), copy);
}

function mergeCopy(base: ErrorCopy, override: Partial<ErrorCopy> | undefined): ErrorCopy {
  if (!override) return base;
  const defined = Object.fromEntries(Object.entries(override).filter(([, value]) => value !== undefined)) as Partial<ErrorCopy>;
  return {
    ...base,
    ...defined,
    known: { ...base.known, ...override.known },
    status: { ...base.status, ...override.status },
  };
}

/** 宿主定义一次基础文案; 页面调用时用 `override` 补充 / 覆盖个别错误码与状态(浅合并)。 */
export function createErrorMessages(
  base: ErrorCopy,
): (cause: unknown, override?: Partial<ErrorCopy>) => string {
  return (cause, override) => errorMessageOf(cause, mergeCopy(base, override));
}

export interface ToastErrorOptions extends ToastOptions {
  /** 给了且错误带请求号时, 文案末尾追加请求号(中文「（标签 请求号）」/ 英文 " (label id)"), 方便用户报给后端排查。 */
  requestIdLabel?: string;
  /** 默认请求号拼法的语言(`en*` → 英文, 其余 → 中文); 缺省中文。 */
  locale?: string;
  /**
   * 自定义「文案 + 请求号」的拼法(如 `${m} (#${id})`); 错误带请求号时调用, 优先于 `requestIdLabel` 的默认格式。
   */
  formatRequestId?: (message: string, requestId: string) => string;
}

function withRequestId(message: string, requestId: string | null, options: ToastErrorOptions): string {
  if (requestId === null) return message;
  if (options.formatRequestId) return options.formatRequestId(message, requestId);
  if (!options.requestIdLabel) return message;
  return defaultLabelsOf(ERROR_MESSAGE_LABEL_CATALOG, options.locale).withRequestId(message, options.requestIdLabel, requestId);
}

/** 去掉只属于本函数的选项, 其余(duration / action …)原样透传给 toast。 */
function toastOptionsOf(options: ToastErrorOptions): ToastOptions {
  const rest: Record<string, unknown> = { ...options };
  delete rest.requestIdLabel;
  delete rest.formatRequestId;
  delete rest.locale;
  return rest as ToastOptions;
}

/**
 * 把错误弹成 error toast, 返回 toast id; 主动取消不弹, 返回 `null`。
 * 默认 id = `error:<code ?? status ?? kind>`: 同类错误替换而不是堆叠, 可用 `options.id` 覆盖。
 */
export function toastError(cause: unknown, copy: ErrorCopy, options: ToastErrorOptions = {}): string | null {
  const info = infoOf(cause, copy);
  if (info.kind === "aborted") return null;
  const text = withRequestId(messageFromInfo(info, copy), info.requestId, options);
  const id = options.id ?? `error:${info.code ?? info.status ?? info.kind}`;
  return toast.error(text, { ...toastOptionsOf(options), id });
}

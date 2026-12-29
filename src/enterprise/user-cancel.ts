/**
 * 用户主动取消:宿主的「确认身份」(step-up / 重新验证)对话框被关掉、请求被 abort 时,适配器以
 * `AbortError`(`DOMException` 或 `name === "AbortError"` 的 Error)/ axios 的 `CanceledError` 落定。
 * 那是用户动作,不是失败:安全面静默收尾(撤 busy、不弹错误 toast、不写行内错误),真失败照旧提示。
 * 沿 `cause` 链最多看 4 层(宿主把取消包进自己的错误类型时仍认得)。不引 `../errors`:登录首屏也用它。
 */
/** 取消的错误名 / 错误码口径的属主(`errors/error-info.ts` 的 aborted 判定也读这里)。 */
export const CANCEL_NAMES: ReadonlySet<string> = new Set(["AbortError", "CanceledError"]);
export const CANCEL_CODES: ReadonlySet<string> = new Set(["ABORT_ERR", "ERR_CANCELED"]);
const MAX_CAUSE_DEPTH = 4;

function isCancelLayer(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false;
  const { name, code } = value as { name?: unknown; code?: unknown };
  return (typeof name === "string" && CANCEL_NAMES.has(name)) || (typeof code === "string" && CANCEL_CODES.has(code));
}

export function isUserCancellation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH && typeof current === "object" && current !== null; depth += 1) {
    if (isCancelLayer(current)) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

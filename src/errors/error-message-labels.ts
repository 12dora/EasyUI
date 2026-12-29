/**
 * toastError 的双语默认文案(纯数据)。
 * 「文案 + 请求号」的拼法随语言走:中文全角括号,英文半角括号前留空格。
 */
import type { BilingualLabels } from "../label-locale";

export interface ErrorMessageLabels {
  /** 在错误文案末尾追加请求号;`label` 为宿主给的 `requestIdLabel`。 */
  withRequestId: (message: string, label: string, requestId: string) => string;
}

export const ERROR_MESSAGE_LABEL_CATALOG: BilingualLabels<ErrorMessageLabels> = {
  name: "errorMessage",
  "zh-CN": { withRequestId: (message, label, requestId) => `${message}（${label} ${requestId}）` },
  en: { withRequestId: (message, label, requestId) => `${message} (${label} ${requestId})` },
};

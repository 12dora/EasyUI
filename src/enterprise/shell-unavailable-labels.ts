/**
 * 冷启动不可达整页(`EnterpriseShellUnavailable`)的默认文案(zh-CN / en 键一致)。
 * 只属于这个组件:会话本身不读它们,所以不放进 `SHELL_SESSION_LABEL_CATALOG`;宿主经组件的 `labels` 逐键覆盖。
 */

import type { BilingualLabels } from "../label-locale";

export interface EnterpriseShellUnavailableLabels {
  title: string;
  /** 说明:不断言「仍已登录」—— 这时恰恰确认不了登录状态。 */
  body: string;
  retry: string;
  /** 次要动作「返回登录」(只在给了 `onSignOut` 时显示)。 */
  signOut: string;
}

export const SHELL_UNAVAILABLE_LABEL_CATALOG: BilingualLabels<EnterpriseShellUnavailableLabels> = {
  name: "enterprise.shell-unavailable",
  "zh-CN": {
    title: "暂时连不上服务器",
    body: "暂时无法确认登录状态，网络或服务恢复后点「重试」继续。",
    retry: "重试",
    signOut: "返回登录",
  },
  en: {
    title: "Cannot reach the server",
    body: "We cannot confirm your sign-in right now. Retry once the network or service is back.",
    retry: "Retry",
    signOut: "Back to sign-in",
  },
};

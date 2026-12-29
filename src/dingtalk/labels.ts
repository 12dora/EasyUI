/**
 * 钉钉 H5 免登界面(`DingTalkH5AuthGate` / `DingTalkH5LoginLanding` / `DingTalkH5LoginFailure`)的默认文案(zh-CN / en 键一致)。
 * 只覆盖库自己知道的失败(JSAPI 阶段、会话防循环);后端错误码的文案由宿主经 `messageOf` 给。
 */

import type { BilingualLabels } from "../label-locale";

export interface DingTalkH5Labels {
  /** 钉钉外落地页标题。 */
  title: string;
  signingIn: string;
  failed: string;
  notInDingTalk: string;
  scriptFailed: string;
  readyTimeout: string;
  /** 免登换来的令牌在防循环窗口内又被拒(`DingTalkSessionError("relogin_guard")`)。 */
  sessionRejected: string;
  /** 兜底:授权码失败及宿主未映射的错误。 */
  generic: string;
  retry: string;
  useAccount: string;
}

export const DINGTALK_H5_LABEL_CATALOG: BilingualLabels<DingTalkH5Labels> = {
  name: "dingtalk.h5",
  "zh-CN": {
    title: "钉钉登录",
    signingIn: "正在通过钉钉登录…",
    failed: "钉钉登录失败",
    notInDingTalk: "请在钉钉中打开，或使用账号登录。",
    scriptFailed: "钉钉组件加载失败，请重试。",
    readyTimeout: "钉钉未就绪，请重试。",
    sessionRejected: "登录状态未被接受，请使用账号登录。",
    generic: "钉钉登录未完成，请重试或使用账号登录。",
    retry: "重试",
    useAccount: "使用账号登录",
  },
  en: {
    title: "DingTalk sign-in",
    signingIn: "Signing in with DingTalk…",
    failed: "DingTalk sign-in failed",
    notInDingTalk: "Open this page in DingTalk, or sign in with your account.",
    scriptFailed: "DingTalk failed to load. Retry.",
    readyTimeout: "DingTalk is not ready. Retry.",
    sessionRejected: "Your session was not accepted. Sign in with your account.",
    generic: "DingTalk sign-in did not complete. Retry or sign in with your account.",
    retry: "Retry",
    useAccount: "Sign in with account",
  },
};

/**
 * 外壳会话相关页面、偏好写回与通知中心的默认文案(zh-CN / en 键一致)。宿主可用 `labels` 逐键覆盖。
 */

import type { BilingualLabels } from "../../label-locale";

export interface EnterpriseShellSessionLabels {
  /** 账户偏好(表格行高 / 行距)写回失败的提示;与外观设置页同一句。 */
  preferenceSaveFailed: string;
  /** 强制改密页顶部的提示。 */
  forcedPasswordNotice: string;
  /** 认证服务不可达而保留了身份时的常驻提示(恢复后自动收起);`""` 不提示。 */
  serverUnreachable: string;
  /** 通知角标加载失败的提示(列表失败铃铛下拉里有行内错误,不弹);`""` 不提示。 */
  notificationsLoadFailed: string;
  /** 铃铛里忽略 / 点开标已读失败的提示(条目已撤回);`""` 不提示。 */
  markReadFailed: string;
  /** 铃铛「全部清除」(全部已读)失败的提示(列表已撤回);`""` 不提示。 */
  markAllReadFailed: string;
}

export const SHELL_SESSION_LABEL_CATALOG: BilingualLabels<EnterpriseShellSessionLabels> = {
  name: "enterprise.shell-session",
  "zh-CN": {
    preferenceSaveFailed: "外观设置保存失败，请重试",
    forcedPasswordNotice: "继续使用前必须修改临时密码。",
    serverUnreachable: "暂时连不上服务器，当前页面已保留，恢复连接后自动继续。",
    notificationsLoadFailed: "通知加载失败，请稍后重试",
    markReadFailed: "标记已读失败，请重试",
    markAllReadFailed: "全部清除失败，请重试",
  },
  en: {
    preferenceSaveFailed: "Failed to save appearance settings. Try again.",
    forcedPasswordNotice: "You must change the temporary password before continuing.",
    serverUnreachable: "Cannot reach the server. This page is kept and will resume when the connection is back.",
    notificationsLoadFailed: "Failed to load notifications. Try again later.",
    markReadFailed: "Failed to mark as read. Try again.",
    markAllReadFailed: "Failed to clear notifications. Try again.",
  },
};

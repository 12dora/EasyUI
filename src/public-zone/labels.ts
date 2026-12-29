/**
 * 外网状态页(`PublicZoneState`)的默认文案(zh-CN / en 键一致)。每种画面一个标题 + 一句说明。
 */
import type { BilingualLabels } from "../label-locale";

export interface PublicZoneLabels {
  openInDingTalkTitle: string;
  openInDingTalkHint: string;
  remoteAccessDeniedTitle: string;
  remoteAccessDeniedHint: string;
  unavailableOutsideTitle: string;
  unavailableOutsideHint: string;
}

export const PUBLIC_ZONE_LABEL_CATALOG: BilingualLabels<PublicZoneLabels> = {
  name: "public-zone",
  "zh-CN": {
    openInDingTalkTitle: "请在钉钉中打开",
    openInDingTalkHint: "外网仅支持从钉钉工作台进入",
    remoteAccessDeniedTitle: "未开通外网访问",
    remoteAccessDeniedHint: "请联系管理员开通，或连接公司网络后使用",
    unavailableOutsideTitle: "外网不可用",
    unavailableOutsideHint: "请连接公司网络后使用",
  },
  en: {
    openInDingTalkTitle: "Open in DingTalk",
    openInDingTalkHint: "Outside the office network, open this app from the DingTalk workbench.",
    remoteAccessDeniedTitle: "Remote access not enabled",
    remoteAccessDeniedHint: "Ask your administrator to enable it, or connect to the office network.",
    unavailableOutsideTitle: "Not available outside the office",
    unavailableOutsideHint: "Connect to the office network to use this page.",
  },
};

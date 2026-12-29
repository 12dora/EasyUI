/**
 * 登录卡「本地账号」相关的内置文案:`label-catalog.ts` 与登录卡的缺省回落共用一份,避免两处漂移。
 * `localLoginWorkAccountHint` 是模板,`{oidcLogin}` 换成工作账号按钮的文案。
 */
export const LOCAL_LOGIN_COPY = {
  "zh-CN": {
    localLoginLink: "使用本地账号登录",
    localLoginEmergencyLink: "管理员应急登录",
    localLoginWorkAccountHint: "如使用工作账号，请选择「{oidcLogin}」",
  },
  en: {
    localLoginLink: "Use a local account",
    localLoginEmergencyLink: "Administrator emergency sign-in",
    localLoginWorkAccountHint: "To use your work account, choose “{oidcLogin}”.",
  },
} as const;

interface LocalLoginCopyLabels {
  oidcLogin: string;
  localLoginLink?: string;
  localLoginEmergencyLink?: string;
  localLoginWorkAccountHint?: string;
}

/** 宿主自带 labels 缺这几项时回落到内置文案;语言按工作账号按钮文案是否含中日韩字符推断。 */
function defaultCopy(labels: LocalLoginCopyLabels): (typeof LOCAL_LOGIN_COPY)["zh-CN" | "en"] {
  return /[㐀-鿿]/.test(labels.oidcLogin) ? LOCAL_LOGIN_COPY["zh-CN"] : LOCAL_LOGIN_COPY.en;
}

/** 收起入口与展开后分隔线的文案(`divider` 仅应急模式覆盖,否则由调用方用 `oidcDivider`)。 */
export function localLoginLinkCopy(labels: LocalLoginCopyLabels, emergency: boolean): { link: string; emergencyDivider: string } {
  const defaults = defaultCopy(labels);
  const emergencyText = labels.localLoginEmergencyLink ?? defaults.localLoginEmergencyLink;
  return { link: emergency ? emergencyText : labels.localLoginLink ?? defaults.localLoginLink, emergencyDivider: emergencyText };
}

/** 本地登录失败后的「请用工作账号」指引,已代入按钮文案。 */
export function resolveWorkAccountHint(labels: LocalLoginCopyLabels): string {
  const template = labels.localLoginWorkAccountHint ?? defaultCopy(labels).localLoginWorkAccountHint;
  return template.replace("{oidcLogin}", labels.oidcLogin);
}

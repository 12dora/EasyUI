/**
 * 应用停用 / 接入凭据失效整页的文案,挂在 `EnterpriseStaticLabelCatalog.appAccess` 上。
 *
 * 「重试」「退出登录」与无权限引导页同词。
 * 单独成文件是为了不把 `label-catalog.ts` 顶过文件规模门禁。
 */

import type { BilingualLabels } from "../label-locale";
import type { EnterpriseAppAccessStateLabels } from "./app-access-state";

export type { EnterpriseAppAccessStateLabels } from "./app-access-state";

export function appAccessLabelsChinese(): EnterpriseAppAccessStateLabels {
  return {
    disabledTitle: "该应用已被管理员停用",
    disabledBody: "如需继续使用，请联系系统管理员重新启用。",
    credentialTitle: "应用接入凭据已失效",
    credentialBody: "请联系系统管理员更新接入凭据后重试。",
    recheck: "重试",
    logout: "退出登录",
  };
}

export function appAccessLabelsEnglish(): EnterpriseAppAccessStateLabels {
  return {
    disabledTitle: "This application has been disabled by an administrator",
    disabledBody: "To keep using it, ask your system administrator to re-enable it.",
    credentialTitle: "This application's access credential is no longer valid",
    credentialBody: "Ask your system administrator to update the access credential, then try again.",
    recheck: "Retry",
    logout: "Sign out",
  };
}

/** `EnterpriseAppAccessState` 的缺省文案:组件 `locale` → `UiLocaleProvider` → zh-CN,`labels` 逐键覆盖。 */
export const APP_ACCESS_LABEL_CATALOG: BilingualLabels<EnterpriseAppAccessStateLabels> = {
  name: "enterprise.appAccess",
  "zh-CN": appAccessLabelsChinese(),
  en: appAccessLabelsEnglish(),
};

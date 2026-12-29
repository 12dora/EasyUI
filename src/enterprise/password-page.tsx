"use client";

/**
 * 修改密码页的默认实现(设置 → 账号安全 → 修改密码,也是强制改密的落点)。
 *
 * 宿主原先各写一份 `settings/security/password/page.tsx`(含复制来的返回链接类名)。这里组合
 * `EnterprisePasswordRecoverySurface` + `EnterpriseChangePasswordForm`,成功后结束本地会话并回登录页;
 * 返回链接用 `Button href`(经 `EasyRouterProvider`)。
 */

import { useCallback } from "react";
import { resolveUiLocale } from "../label-locale";
import { Button } from "../primitives/button";
import { useEasyRouter } from "../router";
import { useUiLocale } from "../ui-locale";
import { localeHref } from "../url/locale-href";
import { completeEnterprisePasswordChange } from "./auth-controller";
import { EnterpriseChangePasswordForm, type ChangePasswordLabels } from "./auth-surfaces";
import { createEnterpriseLabelCatalog } from "./label-catalog";
import { EnterprisePasswordRecoverySurface } from "./page-frames";
import { SHELL_SESSION_LABEL_CATALOG } from "./shell-session/session-labels";

export interface EnterprisePasswordPageLabels {
  /** 页面标题;缺省同提交按钮(「修改密码」)。 */
  title: string;
  forcedNotice: string;
  /** 返回账号安全页的链接文字。 */
  back: string;
  password: ChangePasswordLabels;
}

export interface EnterprisePasswordPageProps {
  /** 强制改密(身份的 `mustChangePassword`):整页居中、不给返回链接。 */
  forced: boolean;
  /** 提交改密;失败请 reject。 */
  onSubmit: (currentPassword: string, newPassword: string) => Promise<void>;
  /** 结束本地会话(清凭据与身份快照)。 */
  clearLocalSession: () => void;
  /** 忘掉登录方式记录;缺省不处理。 */
  clearAuthMethod?: () => void;
  /** 站点语言段;决定缺省地址前缀与默认文案。缺省取 `UiLocaleProvider`。 */
  locale?: string;
  labels?: Partial<Omit<EnterprisePasswordPageLabels, "password">> & { password?: Partial<ChangePasswordLabels> };
  /** 返回链接;缺省 `/<locale>/app/settings/security`。 */
  securityHref?: string;
  /** 改密成功后去哪;缺省 `/<locale>/login?password_changed=1`。 */
  loginTarget?: string;
  /** 跳转;缺省走 `EasyRouterProvider` 的 `navigate(href, { replace: true })`。 */
  navigate?: (href: string) => void;
  /** `toast` = 结果只用 toast 提示;缺省 `inline`。 */
  feedbackMode?: "inline" | "toast";
  /** 缺省 `change-password`(落在页面外壳根节点);返回链接为 `${testId}-back`。 */
  testId?: string;
}

const NO_BRAND = { appName: "", appDescription: "" };
const noop = () => undefined;

function resolveLabels(locale: "zh-CN" | "en", overrides: EnterprisePasswordPageProps["labels"]): EnterprisePasswordPageLabels {
  const catalog = createEnterpriseLabelCatalog(locale, NO_BRAND);
  const password = { ...catalog.security.password, ...overrides?.password };
  return {
    title: overrides?.title ?? password.submit,
    forcedNotice: overrides?.forcedNotice ?? SHELL_SESSION_LABEL_CATALOG[locale].forcedPasswordNotice,
    back: overrides?.back ?? catalog.navigation.backToSecurity,
    password,
  };
}

export function EnterprisePasswordPage(props: EnterprisePasswordPageProps) {
  const context = useUiLocale();
  const uiLocale = resolveUiLocale(props.locale, context);
  const siteLocale = props.locale ?? context ?? "";
  const labels = resolveLabels(uiLocale, props.labels);
  const { navigate: routerNavigate } = useEasyRouter();
  const navigate = props.navigate;
  const go = useCallback((href: string) => (navigate ? navigate(href) : routerNavigate(href, { replace: true })), [navigate, routerNavigate]);
  const { clearLocalSession, clearAuthMethod = noop } = props;
  const loginTarget = props.loginTarget ?? localeHref(siteLocale, "/login?password_changed=1");
  const onSuccess = useCallback(
    () => completeEnterprisePasswordChange({ clearLocalSession, clearAuthMethod, navigate: go, loginTarget }),
    [clearLocalSession, clearAuthMethod, go, loginTarget],
  );
  const testId = props.testId ?? "change-password";
  const backAction = (
    <Button href={props.securityHref ?? localeHref(siteLocale, "/app/settings/security")} variant="ghost" size="sm" testId={`${testId}-back`}>
      {labels.back}
    </Button>
  );
  return (
    <div data-part="password-page">
      <EnterprisePasswordRecoverySurface title={labels.title} forced={props.forced} forcedNotice={labels.forcedNotice} feedbackMode={props.feedbackMode} backAction={backAction} testId={testId}>
        <EnterpriseChangePasswordForm testId={`${testId}-form`} labels={labels.password} feedbackMode={props.feedbackMode} onSubmit={props.onSubmit} onSuccess={onSuccess} />
      </EnterprisePasswordRecoverySurface>
    </div>
  );
}

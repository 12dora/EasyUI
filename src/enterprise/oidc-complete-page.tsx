"use client";

/**
 * 工作账号(OIDC)登录回调页的默认实现:取片段里的令牌、记住登录方式、跳到 `next`(只接受站内地址)。
 * 宿主原先各写一份 `components/oidc-complete.tsx`(含复制来的按钮类名),这里只需传 `persistToken`。
 * 外层的公开页外壳(品牌顶栏、页脚)仍由宿主包:`<HostPublicShell><EnterpriseOidcCompletePage … /></HostPublicShell>`。
 */

import { useCallback, useMemo, type ReactNode } from "react";
import { resolveUiLocale } from "../label-locale";
import { Button } from "../primitives/button";
import { useEasyRouter } from "../router";
import { useUiLocale } from "../ui-locale";
import { localeHref } from "../url/locale-href";
import { EnterpriseOidcCompleteController, type EnterpriseOidcCompleteLabels } from "./auth-controller";
import { createEnterpriseLabelCatalog } from "./label-catalog";

export interface EnterpriseOidcCompletePageProps {
  /** 保存回调带回的会话令牌。 */
  persistToken: (token: string) => void;
  /** 记住「本次是工作账号登录」(退出时据此走 RP 登出);缺省不记。 */
  rememberOidc?: () => void;
  /** 站点语言段(如 `zh-CN`):决定缺省地址前缀与默认文案;缺省取 `UiLocaleProvider`。 */
  locale?: string;
  labels?: Partial<EnterpriseOidcCompleteLabels>;
  /** 回调没带 `next` 时去哪;缺省 `/<locale>/app`。 */
  defaultTarget?: string;
  /** 「返回登录」的地址;缺省 `/<locale>/login`。 */
  loginHref?: string;
  /** 跳转;缺省走 `EasyRouterProvider` 的 `navigate(href, { replace: true })`。 */
  navigate?: (href: string) => void;
  /** 覆盖「返回登录」的渲染;缺省是主按钮样式的 `Button href`。 */
  renderBackLink?: (label: string) => ReactNode;
  /** 缺省 `oidc-complete`;「返回登录」为 `${testId}-back-to-login`。 */
  testId?: string;
}

const NO_BRAND = { appName: "", appDescription: "" };
const noop = () => undefined;

export function EnterpriseOidcCompletePage(props: EnterpriseOidcCompletePageProps) {
  const context = useUiLocale();
  const uiLocale = resolveUiLocale(props.locale, context);
  const siteLocale = props.locale ?? context ?? "";
  const { navigate: routerNavigate } = useEasyRouter();
  const replace = useCallback((href: string) => routerNavigate(href, { replace: true }), [routerNavigate]);
  const labels = useMemo(
    () => ({ ...createEnterpriseLabelCatalog(uiLocale, NO_BRAND).oidcComplete, ...props.labels }),
    [uiLocale, props.labels],
  );
  const loginHref = props.loginHref ?? localeHref(siteLocale, "/login");
  const testId = props.testId ?? "oidc-complete";
  const renderBackLink = props.renderBackLink ?? ((label: string) => (
    <Button href={loginHref} variant="primary" testId={`${testId}-back-to-login`}>{label}</Button>
  ));
  return (
    <div data-part="oidc-complete" data-test-id={testId}>
      <EnterpriseOidcCompleteController
        labels={labels}
        defaultTarget={props.defaultTarget ?? localeHref(siteLocale, "/app")}
        persistToken={props.persistToken}
        rememberOidc={props.rememberOidc ?? noop}
        navigate={props.navigate ?? replace}
        renderBackLink={renderBackLink}
      />
    </div>
  );
}

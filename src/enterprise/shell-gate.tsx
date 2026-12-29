"use client";

import type { ReactNode } from "react";
import { mergeLabels, resolveUiLocale, type UiLocale } from "../label-locale";
import { PageLoadingSkeleton } from "../primitives/page-loading";
import type { PublicZoneStateKind } from "../public-zone/codes";
import { PublicZoneState } from "../public-zone/state";
import { useUiLocale } from "../ui-locale";
import { EnterpriseAppAccessState, type EnterpriseAppAccessBlockedState, type EnterpriseAppAccessStateLabels } from "./app-access-state";
import { createEnterpriseLabelCatalog } from "./label-catalog";
import type { EnterprisePermissionOnboardingIdentity } from "./onboarding-chrome";
import { EnterprisePermissionOnboarding, type EnterprisePermissionOnboardingLabels } from "./permission-onboarding";
import { enterpriseIdentityBadge, type EnterpriseShellGateOptions, type EnterpriseShellGateResult } from "./shell-session/shell-gate";
import type { EnterpriseShellSessionIdentity } from "./shell-session/types";
import { useShellGate } from "./shell-session/use-shell-gate";
import type { EnterpriseShellIdentityState, EnterpriseShellUnavailableState } from "./shell-session/use-shell-identity";
import { EnterpriseShellUnavailable, type EnterpriseShellUnavailableLabels } from "./shell-unavailable";

/**
 * 外壳身份门组件:按 `resolveShellGate` 的判定画对应整页,`ready` 才挂载 `children(identity)`。
 *
 * 只管「画哪一页」,不带任何布局:没有 AppShell / antd / MotionPolicy / 外层 `main`,所以应用框架、考试、打印、
 * 钉钉 H5 都能直接套。每一种状态都可用 `render*` 插槽换成宿主自己的画面(如套一层宿主偏好 Provider、
 * 给骨架屏加宽度容器);改密页缺省同样走 `children(identity)`,宿主用 `renderPasswordChange` 套自己的公开壳。
 * 门自己画的带身份整页(引导页、停用页,缺省或插槽画的都算)外面再套 `wrapIdentityPage`(如站点水印),
 * 不必为了包一层而重写缺省页。
 */

export interface EnterpriseShellGateLabels {
  unavailable: EnterpriseShellUnavailableLabels;
  appAccess: EnterpriseAppAccessStateLabels;
  onboarding: EnterprisePermissionOnboardingLabels;
}

/** 逐组、逐键覆盖缺省文案;缺省 `appAccess` / `onboarding` 取 `createEnterpriseLabelCatalog` 的同名组。 */
export type EnterpriseShellGateLabelOverrides = { [K in keyof EnterpriseShellGateLabels]?: Partial<EnterpriseShellGateLabels[K]> };

export interface EnterpriseShellGateProps<I extends EnterpriseShellSessionIdentity> extends EnterpriseShellGateOptions<I> {
  /** `shellSession.useShellIdentity(params)` 的返回值。 */
  session: EnterpriseShellIdentityState<I>;
  /** 界面语言,决定缺省文案;缺省跟随 `UiLocaleProvider`,再缺省 zh-CN。 */
  locale?: UiLocale;
  /** 不可达页的「返回登录」,一般传 `() => session.signOut("unavailable")`;不给则不显示。 */
  onSignOut?: () => void;
  /** 停用页与引导页的「退出登录」,一般接 `performEnterpriseLogout`。 */
  onLogout: () => void;
  /** 停用页与引导页的「重试」;缺省 `session.refreshIdentity`。 */
  onRecheck?: () => Promise<void> | void;
  /** 停用页与引导页回到前台时节流复查;缺省 true。 */
  recheckOnFocus?: boolean;
  labels?: EnterpriseShellGateLabelOverrides;
  /** 整页徽章;缺省 `enterpriseIdentityBadge`(姓名、与姓名不同的邮箱、头像)。 */
  identityBadge?: (identity: I) => EnterprisePermissionOnboardingIdentity;
  /**
   * 外网拒绝(会话选项 `publicZone` 开启时):缺省 `PublicZoneState` 整页(「未开通外网访问」/「请在钉钉中打开」/「外网不可用」)。
   * 不包 `wrapIdentityPage`(此时没有放行的身份)。
   */
  renderPublicZone?: (kind: PublicZoneStateKind) => ReactNode;
  renderUnavailable?: (unavailable: EnterpriseShellUnavailableState) => ReactNode;
  renderPending?: () => ReactNode;
  renderAppDisabled?: (identity: I, state: EnterpriseAppAccessBlockedState) => ReactNode;
  renderPasswordChange?: (identity: I) => ReactNode;
  renderOnboarding?: (identity: I) => ReactNode;
  /**
   * 包住门自己画的带身份整页:引导页与停用页(含 `credential_invalid`),缺省页或 `render*` 插槽画的都包。
   * 不可达、加载中(还没有身份)不包;改密页与放行内容由宿主在 `renderPasswordChange` / `children` 里自己包。
   */
  wrapIdentityPage?: (identity: I, page: ReactNode) => ReactNode;
  /** 放行后的内容(缺省也用于改密页)。 */
  children: (identity: I) => ReactNode;
}

type CatalogLabels = Pick<EnterpriseShellGateLabels, "onboarding">;

const BRAND_PLACEHOLDER = { appName: "", appDescription: "" };
const catalogCache = new Map<UiLocale, CatalogLabels>();

/** 引导页文案与宿主文案目录同源(不另抄一份),按语言懒取一次;停用页文案由 `EnterpriseAppAccessState` 自取目录。 */
function catalogLabels(locale: UiLocale): CatalogLabels {
  let cached = catalogCache.get(locale);
  if (!cached) {
    const catalog = createEnterpriseLabelCatalog(locale, BRAND_PLACEHOLDER);
    cached = { onboarding: catalog.permissionOnboarding };
    catalogCache.set(locale, cached);
  }
  return cached;
}

interface GateView<I extends EnterpriseShellSessionIdentity> {
  props: EnterpriseShellGateProps<I>;
  uiLocale: UiLocale;
}

function badgeOf<I extends EnterpriseShellSessionIdentity>(props: EnterpriseShellGateProps<I>, identity: I): EnterprisePermissionOnboardingIdentity {
  return props.identityBadge ? props.identityBadge(identity) : enterpriseIdentityBadge(identity);
}

function renderPublicZoneDefault<I extends EnterpriseShellSessionIdentity>({ props, uiLocale }: GateView<I>, kind: PublicZoneStateKind): ReactNode {
  return props.renderPublicZone ? props.renderPublicZone(kind) : <PublicZoneState kind={kind} locale={uiLocale} />;
}

function renderUnavailableDefault<I extends EnterpriseShellSessionIdentity>({ props, uiLocale }: GateView<I>, unavailable: EnterpriseShellUnavailableState): ReactNode {
  if (props.renderUnavailable) return props.renderUnavailable(unavailable);
  return <EnterpriseShellUnavailable locale={uiLocale} onRetry={unavailable.retry} onSignOut={props.onSignOut} labels={props.labels?.unavailable} />;
}

function renderAppDisabledDefault<I extends EnterpriseShellSessionIdentity>({ props, uiLocale }: GateView<I>, identity: I, state: EnterpriseAppAccessBlockedState): ReactNode {
  if (props.renderAppDisabled) return props.renderAppDisabled(identity, state);
  return (
    <EnterpriseAppAccessState
      state={state}
      identity={badgeOf(props, identity)}
      onRecheck={props.onRecheck ?? props.session.refreshIdentity}
      onLogout={props.onLogout}
      recheckOnFocus={props.recheckOnFocus}
      locale={uiLocale}
      labels={props.labels?.appAccess}
    />
  );
}

function renderOnboardingDefault<I extends EnterpriseShellSessionIdentity>({ props, uiLocale }: GateView<I>, identity: I): ReactNode {
  if (props.renderOnboarding) return props.renderOnboarding(identity);
  return (
    <EnterprisePermissionOnboarding
      identity={badgeOf(props, identity)}
      permissionRequestUrl={identity.permissionRequestUrl}
      onRecheck={props.onRecheck ?? props.session.refreshIdentity}
      onLogout={props.onLogout}
      recheckOnFocus={props.recheckOnFocus}
      labels={mergeLabels(catalogLabels(uiLocale).onboarding, props.labels?.onboarding)}
    />
  );
}

function wrapIdentity<I extends EnterpriseShellSessionIdentity>(props: EnterpriseShellGateProps<I>, identity: I, page: ReactNode): ReactNode {
  return props.wrapIdentityPage ? props.wrapIdentityPage(identity, page) : page;
}

function renderGate<I extends EnterpriseShellSessionIdentity>(view: GateView<I>, gate: EnterpriseShellGateResult<I>): ReactNode {
  const { props } = view;
  switch (gate.kind) {
    case "publicZone":
      return renderPublicZoneDefault(view, gate.publicZone.kind);
    case "unavailable":
      return renderUnavailableDefault(view, gate.unavailable);
    case "pending":
      return props.renderPending ? props.renderPending() : <PageLoadingSkeleton testId="shell-pending" />;
    case "appDisabled":
      return wrapIdentity(props, gate.identity, renderAppDisabledDefault(view, gate.identity, gate.appAccessState));
    case "passwordChangeRequired":
      return props.renderPasswordChange ? props.renderPasswordChange(gate.identity) : props.children(gate.identity);
    case "onboarding":
      return wrapIdentity(props, gate.identity, renderOnboardingDefault(view, gate.identity));
    default:
      return props.children(gate.identity);
  }
}

/** 测试标识沿用各整页自己的(`public-zone-state` / `shell-unavailable` / `shell-pending` / `app-access-state` / `permission-onboarding`)。 */
export function EnterpriseShellGate<I extends EnterpriseShellSessionIdentity>(props: EnterpriseShellGateProps<I>) {
  const { session, hasBusinessAccess, isAppAccessBlocked, gates } = props;
  const gate = useShellGate(session, { hasBusinessAccess, isAppAccessBlocked, gates });
  const uiLocale = resolveUiLocale(props.locale, useUiLocale());
  return <>{renderGate({ props, uiLocale }, gate)}</>;
}

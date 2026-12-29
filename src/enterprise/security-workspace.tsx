"use client";

import { useMemo, type ReactNode } from "react";
import { lazyPart } from "../primitives/lazy-part";
import { useDefaultLabels } from "../use-default-labels";
import { toast } from "../toast";
import { EnterpriseChangePasswordForm, type ChangePasswordLabels } from "./auth-surfaces";
import { EnterprisePermissionDeniedPage } from "./surface-helpers";
import type { SecuritySettingsLabels } from "./settings-surfaces";
import { EnterpriseSecurityWorkspace as SecurityPageFrame } from "./settings-surfaces";
import type { PasskeyOperationsProps } from "./security-passkeys";
import type { TotpOperationsProps } from "./security-totp";
import { PasskeysLoadFailure, PasskeysPlaceholder, SECURITY_PART_LABEL_CATALOG, TotpLoadFailure, TotpPlaceholder } from "./security-part-states";

export interface EnterprisePasskeyItem { id: string; name: string | null; createdAt: string | null; lastUsedAt: string | null; }
/**
 * 安全设置的宿主适配器。宿主可以在任一方法里先弹「确认身份」(step-up / 重新输入密码)再调后端。
 *
 * 取消约定:**只有用户主动取消**(关掉确认身份对话框、自己 abort 请求)才以 `AbortError` 落定
 * (`new DOMException("…", "AbortError")`,或 `name === "AbortError"` / axios `CanceledError` 的错误,可包在 `cause` 里):
 * 安全面静默收尾(撤 busy、不弹错误、对话框留着可重试),判定见 `isUserCancellation`。
 * 超时、网络中断、后端拒绝等真失败**不要**用 AbortError —— 超时用 `TimeoutError` 或普通错误,照常提示失败。
 */
export interface EnterpriseSecurityAdapter {
  changePassword(currentPassword: string, newPassword: string): Promise<void>;
  loadTotpStatus(): Promise<{ enabled: boolean }>;
  beginTotp(): Promise<{ secret: string; otpauthUri: string }>;
  confirmTotp(code: string): Promise<void>;
  disableTotp(password: string, code: string): Promise<void>;
  loadPasskeys?(): Promise<readonly EnterprisePasskeyItem[]>;
  beginPasskeyRegistration?(): Promise<{ options: unknown; stateToken: string }>;
  completePasskeyRegistration?(stateToken: string, credential: unknown, name: string): Promise<void>;
  deletePasskey?(id: string): Promise<void>;
}

export interface EnterpriseSecurityOperationsLabels {
  page: Pick<SecuritySettingsLabels, "title" | "description" | "passwordTitle" | "passwordDescription" | "twoFactorTitle" | "twoFactorDescription">;
  password: ChangePasswordLabels & { success: string };
  authenticator: string; authenticatorHint: string; loading: string; statusFailed: string; authenticatorOperationFailed: string; retry: string; enabled: string; enable: string; disable: string;
  /** 身份验证器 / 通行密钥部件的分包取不到;缺省取库内双语文案(按 `locale`)。 */
  partLoadFailed?: string;
  /** 失败态里的「刷新页面」(部署后旧分包已不存在时);缺省取库内双语文案(按 `locale`)。 */
  reloadPage?: string;
  scanQr: string; qrAlt: string; manualEntry: string; currentCode: string; currentPassword: string; cancel: string; confirmEnable: string; confirmDisable: string; missingFields: string; enabledSuccess: string; disabledSuccess: string;
  passkeysTitle: string; passkeysDescription: string; addPasskey: string; passkeyUnsupported: string; passkeysLoadFailed: string; passkeysEmpty: string; passkeyName: string; passkeyNamePlaceholder: string; addPasskeyHint: string; confirmAddPasskey: string; deletePasskey: string; confirmDeletePasskey: string; passkeyUnnamed: string; passkeyAdded: string; passkeyDeleted: string; passkeyOperationFailed: string;
  permissionDenied: string;
  /** Page-unavailable detail for toast-mode EmptyState. */
  permissionDeniedDetail?: string;
  /** Label for the safe root-navigation fallback when the host omits a route action. */
  permissionDeniedAction?: string;
  close: string;
  totpDigit: (position: number) => string;
}

export interface EnterpriseSecurityPermissions {
  password: boolean;
  /** Reading enrollment state and disabling an existing authenticator require advance. */
  totpStatus: boolean;
  createTotp: boolean;
  disableTotp: boolean;
  viewPasskeys: boolean;
  canRegisterPasskeys: boolean;
  canDeletePasskeys: boolean;
}

/*
 * 第二因素按需分包:身份验证器(带 `qrcode`)与通行密钥(带 `motion/react` 列表动效)只在本页真正渲染时才加载,
 * `./enterprise` 与根入口首屏不牵连。占位与两部件首帧同形(见 security-part-states.tsx),揭示时版面不跳;
 * 分包取不到时给出失败态与重试 / 刷新页面。本文件是 "use client",Next app router 下服务端照常渲染(占位或已加载的部件)。
 */

const TotpOperations = /* @__PURE__ */ lazyPart<TotpOperationsProps>(() => import("./security-totp").then((module) => module.TotpOperations), {
  fallback: (props) => <TotpPlaceholder {...props} />,
  failure: (props, retry) => <TotpLoadFailure {...props} onRetry={retry} />,
});

const PasskeyOperations = /* @__PURE__ */ lazyPart<PasskeyOperationsProps>(() => import("./security-passkeys").then((module) => module.PasskeyOperations), {
  fallback: (props) => <PasskeysPlaceholder {...props} />,
  failure: (props, retry) => <PasskeysLoadFailure {...props} onRetry={retry} />,
});

/** 补齐可选文案(分包失败态)的库内缺省。 */
function useSecurityLabels(labels: EnterpriseSecurityOperationsLabels, locale: string | undefined): EnterpriseSecurityOperationsLabels {
  const { partLoadFailed, reloadPage } = useDefaultLabels(SECURITY_PART_LABEL_CATALOG, { partLoadFailed: labels.partLoadFailed, reloadPage: labels.reloadPage }, locale);
  return useMemo(() => ({ ...labels, partLoadFailed, reloadPage }), [labels, partLoadFailed, reloadPage]);
}

/** Complete password, TOTP and passkey settings surface. Hosts supply only transport and labels. */
export function EnterpriseAccountSecuritySurface({
  adapter,
  labels: labelsProp,
  permissions,
  onPasswordChanged,
  feedbackMode = "inline",
  permissionDeniedActions,
  showHeader = true,
  testId = "enterprise-security-settings",
  locale,
}: {
  adapter: EnterpriseSecurityAdapter;
  labels: EnterpriseSecurityOperationsLabels;
  permissions: EnterpriseSecurityPermissions;
  onPasswordChanged?: () => void;
  /** Default `inline` uses inline feedback; hosts may pass `toast`. */
  feedbackMode?: "inline" | "toast";
  /** Optional route-specific action; omission falls back to safe root navigation. */
  permissionDeniedActions?: ReactNode;
  /**
   * `false` when the host page already paints the route's H1 — the surface then
   * renders no `PageHeader` at all, in the granted *and* the denied state, so the
   * page never ends up with two headings or with a heading-less denial notice.
   */
  showHeader?: boolean;
  /** 缺省 `enterprise-security-settings`;子部件见 `EnterpriseSecurityWorkspace`。 */
  testId?: string;
  /** `labels` 里没给的可选文案(`partLoadFailed` / `reloadPage`)按此语言取库内缺省;不给按 `UiLocaleProvider`。 */
  locale?: string;
}) {
  const labels = useSecurityLabels(labelsProp, locale);
  const canUseTotp = permissions.totpStatus || permissions.createTotp || permissions.disableTotp;
  if (!permissions.password && !canUseTotp && !permissions.viewPasskeys) {
    // Page-state EmptyState (title + detail + home), no toast, no redirect.
    // The page header stays outside the gate so the route keeps exactly one H1.
    return (
      <EnterprisePermissionDeniedPage
        title={labels.page.title}
        description={labels.page.description}
        testId={testId}
        surface="security-settings"
        showHeader={showHeader}
        feedbackMode={feedbackMode}
        message={labels.permissionDenied}
        messageDetail={labels.permissionDeniedDetail}
        actions={permissionDeniedActions}
        defaultActionLabel={labels.permissionDeniedAction}
      />
    );
  }
  return <SecurityPageFrame labels={labels.page} showHeader={showHeader} testId={testId} password={renderPassword({ adapter, labels, permissions, onPasswordChanged, feedbackMode, testId })} twoFactor={renderTwoFactor({ adapter, labels, permissions, canUseTotp, feedbackMode, testId })} />;
}

/** 修改密码卡片;无密码权限时为 `undefined`(框架整卡不画)。缺省成功回调弹 toast。 */
function renderPassword({ adapter, labels, permissions, onPasswordChanged, feedbackMode, testId }: { adapter: EnterpriseSecurityAdapter; labels: EnterpriseSecurityOperationsLabels; permissions: EnterpriseSecurityPermissions; onPasswordChanged?: () => void; feedbackMode: "inline" | "toast"; testId: string }): ReactNode {
  if (!permissions.password) return undefined;
  return <EnterpriseChangePasswordForm testId={`${testId}-password`} labels={labels.password} onSubmit={adapter.changePassword} onSuccess={onPasswordChanged ?? (() => toast.success(labels.password.success))} feedbackMode={feedbackMode} />;
}

/**
 * Authenticator and passkeys share the second-factor card, in that order.
 *
 * Called as a function rather than mounted as a component so that "the user may
 * use neither" stays `undefined`: `SecurityPageFrame` drops the whole card on a
 * falsy value, and an element wrapping nothing would leave an empty box behind.
 */
function renderTwoFactor({ adapter, labels, permissions, canUseTotp, feedbackMode, testId }: { adapter: EnterpriseSecurityAdapter; labels: EnterpriseSecurityOperationsLabels; permissions: EnterpriseSecurityPermissions; canUseTotp: boolean; feedbackMode: "inline" | "toast"; testId: string }): ReactNode {
  if (!canUseTotp && !permissions.viewPasskeys) return undefined;
  return (
    <div className="divide-y divide-hairline">
      {canUseTotp ? <TotpOperations adapter={adapter} labels={labels} canLoadStatus={permissions.totpStatus} canCreate={permissions.createTotp} canDisable={permissions.disableTotp} feedbackMode={feedbackMode} testId={`${testId}-totp`} /> : null}
      {permissions.viewPasskeys ? <PasskeyOperations adapter={adapter} labels={labels} canRegister={permissions.canRegisterPasskeys} canDelete={permissions.canDeletePasskeys} feedbackMode={feedbackMode} testId={`${testId}-passkeys`} /> : null}
    </div>
  );
}

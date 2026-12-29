/**
 * EasyAuth 外壳会话(身份快照、身份加载、强制改密门、通知中心、账户偏好)。
 * 宿主入口:`createEnterpriseShellSession(adapter, options)`;纯规则单独导出,便于宿主单测与非组件代码复用。
 */

export { createEnterpriseShellSession, type BoundAccountPreferenceProviderProps, type EnterpriseShellSession } from "./create-shell-session";
export { createShellIdentityStore, type ShellIdentityStore, type ShellIdentityStoreOptions } from "./identity-store";
export {
  createRecheckThrottle,
  createShellLoadOrder,
  scheduleWhenIdle,
  SHELL_IDENTITY_RECHECK_INTERVAL_MS,
  SHELL_IDLE_TIMEOUT_MS,
  type RecheckThrottle,
  type ShellLoadKind,
  type ShellLoadOrder,
  type ShellLoadTicket,
} from "./load-order";
export { reconcileShellIdentity, sameShellIdentity, serializeShellIdentity, withSettledSession } from "./reconcile";
export { SHELL_SESSION_LABEL_CATALOG, type EnterpriseShellSessionLabels } from "./session-labels";
export {
  defaultIsShellAuthError,
  defaultShellLoginHref,
  ENTERPRISE_PASSWORD_PATH,
  forcedPasswordRedirect,
  identityValidationFresh,
  onboardingReady,
  shouldReloadForCredentialChange,
} from "./session-rules";
export type {
  EnterpriseAccountPreferenceKey,
  EnterpriseAccountPreferences,
  EnterpriseCredentialChangePolicy,
  EnterpriseShellAuthFailureContext,
  EnterpriseShellEjectReason,
  EnterpriseShellFailureHooks,
  EnterpriseShellIdentityLoad,
  EnterpriseShellIdentityLoadContext,
  EnterpriseShellInitialIdentity,
  EnterpriseShellNotificationAction,
  EnterpriseShellNotificationErrorContext,
  EnterpriseShellNotificationPage,
  EnterpriseShellNotificationReadEvent,
  EnterpriseShellNotificationsAdapter,
  EnterpriseShellNotificationsOptions,
  EnterpriseShellPublicZoneOptions,
  EnterpriseShellResetReason,
  EnterpriseShellSessionAdapter,
  EnterpriseShellSessionIdentity,
  EnterpriseShellSessionOptions,
  EnterpriseShellSessionSettled,
} from "./types";
export type { EnterpriseShellIdentityParams, EnterpriseShellIdentityState, EnterpriseShellUnavailableState } from "./use-shell-identity";
export type { EnterpriseShellNotificationsState } from "./use-shell-notifications";
export type { EnterpriseShellPublicZoneBlock } from "./use-public-zone-failure";
export {
  defaultIsAppAccessBlocked,
  enterpriseAppAccessBlockedState,
  enterpriseIdentityBadge,
  resolveShellGate,
  type EnterpriseShellGateIdentityFields,
  type EnterpriseShellGateInput,
  type EnterpriseShellGateKind,
  type EnterpriseShellGateOptions,
  type EnterpriseShellGateResult,
  type EnterpriseShellGateSwitches,
} from "./shell-gate";
export { useShellGate } from "./use-shell-gate";
export {
  applyNotificationReadEvent,
  EMPTY_NOTIFICATION_READ_SYNC_STATE,
  notificationReadPendingIds,
  pruneNotificationReadState,
  type NotificationReadSyncEffect,
  type NotificationReadSyncState,
} from "./notification-read-sync";
export { useNotificationReadSync, type NotificationReadSyncOptions, type NotificationReadSyncResult } from "./use-notification-read-sync";

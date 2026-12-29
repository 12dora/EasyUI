import type { EnterpriseAppearanceSettingsLabels } from "./appearance-settings-surface";
import { AMOUNT_SCALE_LABEL_CATALOG } from "../amount-scale-labels";
import { WEIGHT_SCALE_LABEL_CATALOG } from "../weight-scale-labels";
import { APPEARANCE_THEME_LABEL_CATALOG } from "./appearance/appearance-theme-labels";
import type { EnterpriseGeneralSettingsLabels } from "./general-settings-surface";
import type { NotificationSettingsLabels } from "./notification-settings-types";
import { notificationChannelLabelsChinese, notificationChannelLabelsEnglish } from "./notification-channel-labels";
import type { EnterpriseLoginControllerLabels, EnterpriseOidcCompleteLabels } from "./auth-controller";
import type { EnterpriseAccessSettingsLabels } from "./access-settings-surface";
import type { EnterpriseDeliveryStatusLabels } from "./delivery-status";
import type { EnterpriseSecurityOperationsLabels } from "./security-workspace";
import type { EnterpriseUpstreamHealthControllerLabels } from "./upstream-health-controller";
import type { EnterpriseShellLabels } from "./models";
import type { EnterprisePermissionOnboardingLabels } from "./permission-onboarding";
import { appAccessLabelsChinese, appAccessLabelsEnglish, type EnterpriseAppAccessStateLabels } from "./app-access-labels";
import type { EnterpriseIdentityLabels } from "./identity-label";
import { LOCAL_LOGIN_COPY } from "./login-local-copy";

export type EnterpriseCatalogLocale = "zh-CN" | "en";

export interface EnterpriseCatalogBrand {
  appName: string;
  appDescription: string;
  footerText?: string;
}

export interface EnterpriseStaticLabelCatalog {
  locale: EnterpriseCatalogLocale;
  metadata: { title: string; description: string };
  navigation: { menu: string; close: string; backToMain: string; collapseSidebar: string; expandSidebar: string; settings: string; security: string; access: string; upstream: string; general: string; appearance: string; notificationSettings: string; dashboard: string; backToSecurity: string };
  common: { permissionDenied: string; loading: string; retry: string; notAvailable: string; permissionCount: (count: number) => string };
  shell: EnterpriseShellLabels;
  login: EnterpriseLoginControllerLabels;
  security: EnterpriseSecurityOperationsLabels;
  access: EnterpriseAccessSettingsLabels;
  upstream: EnterpriseUpstreamHealthControllerLabels;
  /** Notification outbox delivery wording, shared by every host that sends through EasyAuth notify. */
  delivery: EnterpriseDeliveryStatusLabels;
  notifications: { title: string; description: string; empty: string; loadFailed: string; retry: string; refresh: string; dismiss: string };
  generalSettings: EnterpriseGeneralSettingsLabels;
  /** 「外观」设置页(表格密度);见 `EnterpriseAppearanceSettingsSurface`。 */
  appearanceSettings: EnterpriseAppearanceSettingsLabels;
  /** 「通知」设置页(场景开关);见 `EnterpriseNotificationSettingsSurface`。与收件箱的 `notifications` 是两回事。 */
  notificationSettings: NotificationSettingsLabels;
  /** User-menu identity line; see `resolveEnterpriseIdentityLabel`. */
  identity: EnterpriseIdentityLabels;
  /** Full-page zero-grant landing; see `EnterprisePermissionOnboarding`. */
  permissionOnboarding: EnterprisePermissionOnboardingLabels;
  /** Full-page app disabled / credential-invalid landing; see `EnterpriseAppAccessState`. */
  appAccess: EnterpriseAppAccessStateLabels;
  public: { loginEyebrow: string; loggedOutTitle: string; loggedOutDescription: string; loginAgain: string; footer: string };
  oidcComplete: EnterpriseOidcCompleteLabels;
}

/** Package-owned bilingual catalog for every shared enterprise surface (business-facing copy). */
export function createEnterpriseLabelCatalog(locale: EnterpriseCatalogLocale, brand: EnterpriseCatalogBrand): EnterpriseStaticLabelCatalog {
  const catalog = locale === "en" ? englishCatalog(brand) : chineseCatalog(brand);
  return {
    ...catalog,
    access: {
      ...catalog.access,
      authorization: {
        ...catalog.access.authorization,
        authorizationTitle: locale === "en" ? "Permissions service" : "权限服务",
        authorizationDescription: locale === "en" ? "Business permissions and subject status." : "业务权限与主体状态。",
        credential: locale === "en" ? "Service credential" : "服务凭据",
      },
    },
  };
}

/** 每种语言目录里多处复用的公共文案(权限不足提示 / 加载 / 重试 / 关闭)。 */
interface CatalogCommonCopy {
  permissionDenied: string;
  permissionDeniedDetail: string;
  permissionDeniedAction: string;
  loading: string;
  retry: string;
  close: string;
}

/** 中文目录里多处复用的公共文案。 */
const CHINESE_COMMON: CatalogCommonCopy = {
  permissionDenied: "当前账号没有访问此页面的权限。",
  permissionDeniedDetail: "可返回工作台，使用当前账号可访问的功能。",
  permissionDeniedAction: "返回工作台",
  loading: "正在加载",
  retry: "重试",
  close: "关闭",
};

function chineseCatalog(brand: EnterpriseCatalogBrand): EnterpriseStaticLabelCatalog {
  // Title kept for inline hosts; toast-mode EmptyState adds detail + home action.
  const { permissionDenied, permissionDeniedDetail, permissionDeniedAction, loading, retry, close } = CHINESE_COMMON;
  return {
    locale: "zh-CN",
    metadata: { title: brand.appName, description: brand.appDescription },
    navigation: { menu: "菜单", close, backToMain: "返回主菜单", collapseSidebar: "收起侧栏", expandSidebar: "展开侧栏", settings: "设置", security: "安全", access: "登录与权限", upstream: "系统服务", general: "通用", appearance: "外观", notificationSettings: "通知", dashboard: "工作台", backToSecurity: "返回安全设置" },
    common: { permissionDenied, loading, retry, notAvailable: "—", permissionCount: (count) => `${count} 项权限` },
    shell: { switchLanguage: "切换语言", notifications: "通知", notificationsEmpty: "暂无通知", notificationsLoadFailed: "通知加载失败", notificationsClearAll: "全部清除", notificationsViewAll: "查看全部", notificationsDismiss: "忽略", userMenu: "用户菜单", securitySettings: "安全设置", logout: "退出登录", loggingOut: "正在退出" },
    login: loginChinese(),
    security: securityChinese(CHINESE_COMMON),
    access: {
      page: { title: "登录与权限", tabsAriaLabel: "登录与权限", description: "登录方式与业务权限。", loginTab: "工作账号登录", permissionsTab: "业务权限", authentikTitle: "工作账号登录", authentikDescription: "公司统一身份登录服务。", easyAuthTitle: "权限服务", easyAuthDescription: "业务权限、数据范围与菜单授权。", configured: "已配置", notConfigured: "未配置", endpoint: "服务地址", lastChecked: "最近检查" },
      configuration: { loading: "正在加载配置", loadFailed: "配置加载失败", saveFailed: "配置保存失败", saved: "配置已保存", save: "保存", enabled: "启用工作账号登录", configured: "已配置", notConfigured: "未配置", clearSecret: "清除已保存凭据", authorityHint: "留空则保留现有凭据。更改地址会清除旧凭据。", oidcTitle: "工作账号登录配置", oidcDescription: "配置工作账号登录与回调地址。", issuer: "登录服务地址", clientId: "应用标识", clientSecret: "应用密钥", scopes: "授权范围", scopesHint: "登录时向身份服务申请的信息范围。", scopeOptions: { openid: "基础身份（必需）", profile: "姓名与用户名", email: "邮箱", dingtalk: "钉钉用户标识" }, authorizationEndpoint: "授权地址", tokenEndpoint: "令牌地址", jwksUri: "密钥集地址", userinfoEndpoint: "用户信息地址", redirectBaseUrl: "回调站点地址", redirectUri: "回调地址", frontendBaseUrl: "前端地址", serverBaseUrl: "服务端地址", easyAuthTitle: "权限服务配置", easyAuthDescription: "配置权限服务地址、应用凭据与权限申请入口。", baseUrl: "权限服务地址", appKey: "AppKey", credential: "应用凭据", webhookSecret: "Webhook 密钥", webhookSecretHint: "须与权限服务事件密钥一致。", permissionRequestUrl: "权限申请地址", discover: "自动发现", connectionTest: "测试连接", advancedTitle: "高级管理员配置", advancedDescription: "协议端点等高级项，仅管理员需要。", operationSucceeded: "操作成功", operationFailed: "操作失败", retry: "重试", guides: {} },
      authorization: authorizationChinese(close, loading),
      directory: directoryChinese(),
      permissionDenied,
      permissionDeniedDetail,
      permissionDeniedAction,
    },
    upstream: { title: "系统服务", description: "查看登录与权限等系统服务的运行状态。", refresh: "刷新", empty: "暂无服务", lastChecked: "最近检查", endpoint: "地址", loadFailed: "系统服务状态加载失败", checkSucceeded: "状态检查完成", checkFailed: "状态检查失败", permissionDenied: "当前账号没有访问系统服务状态的权限。", permissionDeniedDetail, permissionDeniedAction, checkedAt: (relative) => `检查于 ${relative}`, checkedAtNever: "尚未检查", status: { healthy: "运行正常", warning: "警告", unhealthy: "异常", unknown: "尚未检查" }, dependencyNames: { database: "数据库", easyauth: "权限服务", authentik: "工作账号登录", authentik_directory: "用户目录", scheduler: "定时任务", dingtalk_notify: "通知服务（钉钉）" }, summaries: { healthy: "运行正常", warning: "需要关注", unhealthy: "服务异常", unknown: "状态未知", notChecked: "尚未检查", notSupported: "当前环境不支持此服务", notConfigured: "尚未配置" } },
    delivery: deliveryChinese(),
    notifications: { title: "通知", description: "本账号的通知。", empty: "暂无通知", loadFailed: "通知加载失败", retry, refresh: "刷新", dismiss: "忽略" },
    generalSettings: generalSettingsChinese(retry), appearanceSettings: appearanceSettingsChinese(retry), notificationSettings: notificationSettingsChinese(retry), ...identityAndOnboardingChinese(),
    public: { loginEyebrow: "企业账号", loggedOutTitle: "已退出登录", loggedOutDescription: "会话已结束。", loginAgain: "重新登录", footer: brand.footerText ?? brand.appName },
    oidcComplete: { processing: "正在完成工作账号登录…", missingTitle: "登录未完成", missingDescription: "工作账号登录未完成，请重新登录。", back: "返回登录" },
  };
}

/** 中文登录页文案。 */
function loginChinese(): EnterpriseLoginControllerLabels {
  return {
    title: "登录", username: "用户名", password: "密码", login: "登录", loggingIn: "正在登录", oidcLogin: "使用工作账号登录", oidcDivider: "或使用本地账号登录", oidcDisabledReason: "工作账号登录未启用",
    secondFactorTitle: "两步验证", secondFactorSubtitle: "选择验证方式", secondFactorSubtitleTotp: "输入验证器中的 6 位验证码", secondFactorSubtitlePasskey: "使用通行密钥完成验证", methodTotp: "验证器验证码", methodPasskey: "通行密钥", totpCode: "验证码", verifyAndLogin: "验证并登录", passkeyHint: "使用通行密钥验证", passkeyVerify: "使用通行密钥验证", passkeyVerifying: "验证中…", passkeyUnsupported: "当前浏览器不支持通行密钥",
    usernameRequired: "请输入用户名", passwordRequired: "请输入密码", totpRequired: "请输入验证码", invalidCredentials: "用户名或密码错误", invalidTotp: "验证码错误", unknownError: "登录失败", passkeyCancelled: "已取消通行密钥验证", passkeyFailed: "通行密钥验证失败",
    oidcLoading: "正在检查工作账号登录…", oidcLoadFailed: "无法读取工作账号登录状态，请重试。", oidcRetry: "重试", unavailableTitle: "暂无可用的登录方式", unavailableDescription: "请联系管理员。",
    ...LOCAL_LOGIN_COPY["zh-CN"],
    oidcErrorTitle: "工作账号登录未完成", oidcErrorUnknown: "工作账号登录失败，请重试或联系管理员。", oidcErrors: { access_denied: "工作账号登录被取消或拒绝，请重试。", not_configured: "工作账号登录未启用，请联系管理员。", state_mismatch: "登录已过期，请重新开始。", missing_code: "工作账号登录未完成，请重试。", unreachable: "工作账号登录暂时不可用，请稍后重试。", invalid_response: "工作账号登录暂时不可用，请稍后重试。", invalid_token: "工作账号登录未完成，请重试。", inactive_user: "该账号已停用。", identity_binding_conflict: "无法关联已有账号，请联系管理员。" },
  };
}

/** 中文安全设置文案。 */
function securityChinese(common: CatalogCommonCopy): EnterpriseSecurityOperationsLabels {
  const { permissionDenied, permissionDeniedDetail, permissionDeniedAction, loading, retry, close } = common;
  return {
    page: { title: "安全", description: "管理应急账号的密码和两步验证。", passwordTitle: "密码", passwordDescription: "修改应急账号密码。工作账号密码由身份服务管理。", twoFactorTitle: "两步验证", twoFactorDescription: "管理验证器与通行密钥。" },
    password: { currentPassword: "当前密码", newPassword: "新密码", confirmPassword: "确认新密码", submit: "修改密码", submitting: "正在提交", tooShort: "新密码至少 8 位", mismatch: "两次输入的新密码不一致", failed: "密码修改失败", success: "密码已修改" },
    authenticatorOperationFailed: "验证器操作失败，请重试",
    partLoadFailed: "加载失败", reloadPage: "刷新页面",
    authenticator: "验证器", authenticatorHint: "为本地账号启用 TOTP 身份验证器。", loading, statusFailed: "验证器状态加载失败", retry, enabled: "已启用", enable: "启用", disable: "停用", scanQr: "使用验证器扫描二维码", qrAlt: "验证器二维码", manualEntry: "手动输入密钥", currentCode: "验证码", currentPassword: "当前密码", cancel: "取消", confirmEnable: "确认启用", confirmDisable: "停用验证器", missingFields: "请填写所有必填项", enabledSuccess: "验证器已启用", disabledSuccess: "验证器已停用",
    passkeysTitle: "通行密钥", passkeysDescription: "管理此账号已登记的通行密钥。", addPasskey: "添加", passkeyUnsupported: "当前浏览器不支持通行密钥", passkeysLoadFailed: "通行密钥加载失败", passkeysEmpty: "暂无通行密钥", passkeyName: "通行密钥名称", passkeyNamePlaceholder: "例如 MacBook 指纹", addPasskeyHint: "命名后按浏览器提示完成验证。", confirmAddPasskey: "开始验证", deletePasskey: "删除", confirmDeletePasskey: "确认删除", passkeyUnnamed: "未命名通行密钥", passkeyAdded: "通行密钥已添加", passkeyDeleted: "通行密钥已删除", passkeyOperationFailed: "通行密钥操作失败", permissionDenied, permissionDeniedDetail, permissionDeniedAction, close, totpDigit: (position) => `验证码第 ${position} 位`,
  };
}

/** 中文用户目录同步文案。 */
function directoryChinese(): EnterpriseAccessSettingsLabels["directory"] {
  return {
      title: "用户目录同步", description: "从用户目录同步人员名单。",
      save: "保存", enabled: "启用用户目录同步", baseUrl: "目录服务地址", appKey: "AppKey",
      credential: "目录凭据", credentialHint: "留空则保留现有凭据。需与权限凭据分开申请。",
      configured: "已配置", notConfigured: "未配置", clearSecret: "清除已保存凭据",
      authMode: "认证方式", authModes: { static_app_token: "应用静态凭据", oauth_client_credentials: "OAuth 客户端凭据" },
      syncInterval: "同步间隔", syncIntervalUnit: "单位：分钟", connectionTest: "测试连接", syncNow: "同步",
      operationSucceeded: "操作成功", operationFailed: "操作失败",
      lastSyncTitle: "最近一次同步", lastSyncNever: "尚未同步。", lastSyncAt: "同步时间",
      statusLabels: { completed: "已完成", not_authoritative: "数据不完整，未写入", drift: "目录已变更，未写入", failed: "失败", not_configured: "未配置" },
      statusExplanations: {
        completed: "已完整读取目录并应用变更。",
        not_authoritative: "数据不完整或已过期，未写入。",
        drift: "读取期间目录已变更，本次已放弃。",
        failed: "同步未完成，本地数据未变。",
        not_configured: "未配置用户目录，不会同步。",
      },
      trustAuthoritative: "目录中已移除的人员已停用。",
      trustNotAuthoritative: "数据不完整，未停用人员。下列为读取计数。",
      trustUnchanged: "未写入变更，未停用人员。",
      trustNotConfigured: "尚未同步，本地数据未变。",
      incomplete: "目录未读取完整（分页未取完或部分来源不可用）。",
      stale: "目录数据已过期。",
      counts: { upstreamTotal: "目录人数", created: "新增", updated: "更新", deactivated: "停用", unmapped: "无登录账号" },
      unmappedHint: "已建档，可担任负责人或审批人，但不能登录。",
      errorDetail: "错误详情", notAvailable: "—",
  };
}

/** 中文通知发送状态文案。 */
function deliveryChinese(): EnterpriseDeliveryStatusLabels {
  return {
    title: "发送状态",
    statusLabels: { queued: "排队中", accepted: "已受理", sent: "已发送", delivered: "已送达", failed: "失败", superseded: "已作废" },
    statusExplanations: {
      queued: "已入队，尚未提交通知服务。",
      accepted: "通知服务已受理，待发往钉钉。",
      sent: "钉钉已接收该消息。",
      delivered: "已收到送达回执。",
      failed: "发送失败。不支持手动重发。",
      superseded: "已被新提醒取代，不再发送。",
    },
    acceptedAt: "受理时间", sentAt: "发送时间", deliveredAt: "送达时间", lastReconciledAt: "最近对账",
    providerMessageId: "通知服务消息号", recipientCount: "接收人数", lastError: "错误信息",
    unconfirmedHint: "超过 24 小时无回执。",
    notAvailable: "—",
  };
}

/** 英文目录里多处复用的公共文案。 */
const ENGLISH_COMMON: CatalogCommonCopy = {
  permissionDenied: "This account cannot access this page.",
  permissionDeniedDetail: "You can return to the workbench and use the pages you have access to.",
  permissionDeniedAction: "Back to workbench",
  loading: "Loading",
  retry: "Retry",
  close: "Close",
};

function englishCatalog(brand: EnterpriseCatalogBrand): EnterpriseStaticLabelCatalog {
  // Title kept for inline hosts; toast-mode EmptyState adds detail + home action.
  const { permissionDenied, permissionDeniedDetail, permissionDeniedAction, loading, retry, close } = ENGLISH_COMMON;
  return {
    locale: "en",
    metadata: { title: brand.appName, description: brand.appDescription },
    navigation: { menu: "Menu", close, backToMain: "Back to main menu", collapseSidebar: "Collapse sidebar", expandSidebar: "Expand sidebar", settings: "Settings", security: "Security", access: "Sign-in & permissions", upstream: "System services", general: "General", appearance: "Appearance", notificationSettings: "Notifications", dashboard: "Workbench", backToSecurity: "Back to security settings" },
    common: { permissionDenied, loading, retry, notAvailable: "—", permissionCount: (count) => `${count} permissions` },
    shell: { switchLanguage: "Switch language", notifications: "Notifications", notificationsEmpty: "No notifications", notificationsLoadFailed: "Failed to load notifications", notificationsClearAll: "Clear all", notificationsViewAll: "View all", notificationsDismiss: "Dismiss", userMenu: "User menu", securitySettings: "Security settings", logout: "Sign out", loggingOut: "Signing out" },
    login: loginEnglish(),
    security: securityEnglish(ENGLISH_COMMON),
    access: {
      page: { title: "Sign-in & permissions", tabsAriaLabel: "Sign-in & permissions", description: "Sign-in methods and business permissions.", loginTab: "Work-account sign-in", permissionsTab: "Permissions", authentikTitle: "Work-account sign-in", authentikDescription: "Company single sign-on for work accounts.", easyAuthTitle: "Permissions service", easyAuthDescription: "Business permissions, data scopes and navigation grants.", configured: "Configured", notConfigured: "Not configured", endpoint: "Service URL", lastChecked: "Last checked" },
      configuration: { loading: "Loading configuration", loadFailed: "Failed to load configuration", saveFailed: "Failed to save configuration", saved: "Configuration saved", save: "Save", enabled: "Enable work-account sign-in", configured: "Configured", notConfigured: "Not configured", clearSecret: "Clear saved credential", authorityHint: "Leave blank to keep the current credential. Changing the URL clears the old one.", oidcTitle: "Work-account sign-in configuration", oidcDescription: "Configure work-account sign-in and callback URLs.", issuer: "Sign-in service URL", clientId: "Application ID", clientSecret: "Application secret", scopes: "Scopes", scopesHint: "Information requested from the identity service at sign-in.", scopeOptions: { openid: "Basic identity (required)", profile: "Name and username", email: "Email", dingtalk: "DingTalk user ID" }, authorizationEndpoint: "Authorization URL", tokenEndpoint: "Token URL", jwksUri: "Key set URL", userinfoEndpoint: "User info URL", redirectBaseUrl: "Callback site URL", redirectUri: "Redirect URI", frontendBaseUrl: "Frontend URL", serverBaseUrl: "Server URL", easyAuthTitle: "Permissions service configuration", easyAuthDescription: "Configure the permissions service URL, app credential and permission-request entry.", baseUrl: "Permissions service URL", appKey: "App key", credential: "App credential", webhookSecret: "Webhook secret", webhookSecretHint: "Must match the permissions service event secret.", permissionRequestUrl: "Permission request URL", discover: "Discover", connectionTest: "Test connection", advancedTitle: "Advanced administrator configuration", advancedDescription: "Protocol endpoints — for administrators only.", operationSucceeded: "Operation succeeded", operationFailed: "Operation failed", retry: "Retry", guides: {} },
      authorization: authorizationEnglish(close, loading),
      directory: directoryEnglish(),
      permissionDenied,
      permissionDeniedDetail,
      permissionDeniedAction,
    },
    upstream: { title: "System services", description: "Check the status of sign-in and permissions services.", refresh: "Refresh", empty: "No services", lastChecked: "Last checked", endpoint: "URL", loadFailed: "Failed to load system service status", checkSucceeded: "Status check completed", checkFailed: "Status check failed", permissionDenied: "This account cannot view system service status.", permissionDeniedDetail, permissionDeniedAction, checkedAt: (relative) => `Checked ${relative}`, checkedAtNever: "Not checked yet", status: { healthy: "Running normally", warning: "Warning", unhealthy: "Unhealthy", unknown: "Not checked" }, dependencyNames: { database: "Database", easyauth: "Permissions service", authentik: "Work-account sign-in", authentik_directory: "User directory", scheduler: "Task scheduler", dingtalk_notify: "Notifications (DingTalk)" }, summaries: { healthy: "Running normally", warning: "Needs attention", unhealthy: "Service issue", unknown: "Status unknown", notChecked: "Not checked", notSupported: "Not available in this environment", notConfigured: "Not configured" } },
    delivery: deliveryEnglish(),
    notifications: { title: "Notifications", description: "Notifications for this account.", empty: "No notifications", loadFailed: "Failed to load notifications", retry, refresh: "Refresh", dismiss: "Dismiss" },
    generalSettings: generalSettingsEnglish(retry), appearanceSettings: appearanceSettingsEnglish(retry), notificationSettings: notificationSettingsEnglish(retry), ...identityAndOnboardingEnglish(),
    public: { loginEyebrow: "Enterprise account", loggedOutTitle: "Signed out", loggedOutDescription: "The session has ended.", loginAgain: "Sign in again", footer: brand.footerText ?? brand.appName },
    oidcComplete: { processing: "Completing work-account sign-in…", missingTitle: "Sign-in did not finish", missingDescription: "Work-account sign-in did not finish. Please try again.", back: "Back to sign in" },
  };
}

/** 英文登录页文案。 */
function loginEnglish(): EnterpriseLoginControllerLabels {
  return {
    title: "Sign in", username: "Username", password: "Password", login: "Sign in", loggingIn: "Signing in", oidcLogin: "Continue with work account", oidcDivider: "or use a local account", oidcDisabledReason: "Work-account sign-in is not enabled",
    secondFactorTitle: "Two-step verification", secondFactorSubtitle: "Choose a verification method", secondFactorSubtitleTotp: "Enter the six-digit code from your authenticator", secondFactorSubtitlePasskey: "Verify with your passkey", methodTotp: "Authenticator code", methodPasskey: "Passkey", totpCode: "Verification code", verifyAndLogin: "Verify and sign in", passkeyHint: "Verify with a passkey.", passkeyVerify: "Verify with passkey", passkeyVerifying: "Verifying…", passkeyUnsupported: "This browser does not support passkeys",
    usernameRequired: "Enter your username", passwordRequired: "Enter your password", totpRequired: "Enter the verification code", invalidCredentials: "Invalid username or password", invalidTotp: "Invalid verification code", unknownError: "Sign-in failed", passkeyCancelled: "Passkey verification was cancelled", passkeyFailed: "Passkey verification failed",
    oidcLoading: "Checking work-account sign-in…", oidcLoadFailed: "Work-account sign-in status could not be loaded. Please try again.", oidcRetry: "Retry", unavailableTitle: "No sign-in method available", unavailableDescription: "Contact your administrator.",
    ...LOCAL_LOGIN_COPY.en,
    oidcErrorTitle: "Work-account sign-in did not finish", oidcErrorUnknown: "Work-account sign-in failed. Please try again or contact an administrator.", oidcErrors: { access_denied: "Work-account sign-in was cancelled or denied. Please try again.", not_configured: "Work-account sign-in is not available. Contact an administrator.", state_mismatch: "Your sign-in attempt expired. Start again.", missing_code: "Work-account sign-in did not finish. Try again.", unreachable: "Work-account sign-in is temporarily unavailable. Contact an administrator if this continues.", invalid_response: "Work-account sign-in is temporarily unavailable. Contact an administrator if this continues.", invalid_token: "Work-account sign-in did not finish. Try again.", inactive_user: "This account has been deactivated.", identity_binding_conflict: "Cannot link to an existing account. Contact an administrator." },
  };
}

/** 英文安全设置文案。 */
function securityEnglish(common: CatalogCommonCopy): EnterpriseSecurityOperationsLabels {
  const { permissionDenied, permissionDeniedDetail, permissionDeniedAction, loading, retry, close } = common;
  return {
    page: { title: "Security", description: "Manage the break-glass account password and two-step verification.", passwordTitle: "Password", passwordDescription: "Change the break-glass account password. Work-account passwords are managed by the identity service.", twoFactorTitle: "Two-step verification", twoFactorDescription: "Manage authenticators and passkeys." },
    password: { currentPassword: "Current password", newPassword: "New password", confirmPassword: "Confirm new password", submit: "Change password", submitting: "Submitting", tooShort: "The new password must contain at least 8 characters", mismatch: "The new passwords do not match", failed: "Failed to change password", success: "Password changed" },
    authenticatorOperationFailed: "Authenticator operation failed. Please try again.",
    partLoadFailed: "Failed to load", reloadPage: "Reload page",
    authenticator: "Authenticator", authenticatorHint: "Enable a TOTP authenticator for this local account.", loading, statusFailed: "Failed to load authenticator status", retry, enabled: "Enabled", enable: "Enable", disable: "Disable", scanQr: "Scan this QR code with your authenticator", qrAlt: "Authenticator QR code", manualEntry: "Manual entry secret", currentCode: "Verification code", currentPassword: "Current password", cancel: "Cancel", confirmEnable: "Confirm enrollment", confirmDisable: "Disable authenticator", missingFields: "Complete all required fields", enabledSuccess: "Authenticator enabled", disabledSuccess: "Authenticator disabled",
    passkeysTitle: "Passkeys", passkeysDescription: "Manage passkeys registered to this account.", addPasskey: "Add", passkeyUnsupported: "Passkeys are unavailable in this browser", passkeysLoadFailed: "Failed to load passkeys", passkeysEmpty: "No passkeys", passkeyName: "Passkey name", passkeyNamePlaceholder: "MacBook fingerprint", addPasskeyHint: "Name this passkey, then follow the browser prompt.", confirmAddPasskey: "Start verification", deletePasskey: "Delete", confirmDeletePasskey: "Confirm delete", passkeyUnnamed: "Unnamed passkey", passkeyAdded: "Passkey added", passkeyDeleted: "Passkey deleted", passkeyOperationFailed: "Passkey operation failed", permissionDenied, permissionDeniedDetail, permissionDeniedAction, close, totpDigit: (position) => `Code digit ${position}`,
  };
}

/** 英文用户目录同步文案。 */
function directoryEnglish(): EnterpriseAccessSettingsLabels["directory"] {
  return {
      title: "User directory sync", description: "Sync the staff list from the user directory.",
      save: "Save", enabled: "Enable user directory sync", baseUrl: "Directory service URL", appKey: "App key",
      credential: "Directory credential", credentialHint: "Leave blank to keep the current credential. Issue it separately from the permissions credential.",
      configured: "Configured", notConfigured: "Not configured", clearSecret: "Clear saved credential",
      authMode: "Authentication mode", authModes: { static_app_token: "Static app credential", oauth_client_credentials: "OAuth client credentials" },
      syncInterval: "Sync interval", syncIntervalUnit: "Unit: minutes", connectionTest: "Test connection", syncNow: "Sync",
      operationSucceeded: "Operation succeeded", operationFailed: "Operation failed",
      lastSyncTitle: "Last sync", lastSyncNever: "Not synced yet.", lastSyncAt: "Synced at",
      statusLabels: { completed: "Completed", not_authoritative: "Incomplete data, not written", drift: "Directory changed, not written", failed: "Failed", not_configured: "Not configured" },
      statusExplanations: {
        completed: "The full directory was read and its changes applied.",
        not_authoritative: "Incomplete or stale data was not written.",
        drift: "The directory changed during the read; this run was discarded.",
        failed: "Sync did not finish; local data is unchanged.",
        not_configured: "Sync requires a configured user directory.",
      },
      trustAuthoritative: "People removed from the directory were deactivated.",
      trustNotAuthoritative: "Data incomplete; nobody deactivated. Counts below are read counts.",
      trustUnchanged: "Nothing written; nobody deactivated.",
      trustNotConfigured: "No sync yet. Local data is unchanged.",
      incomplete: "The directory was not read in full (pages missing, or a source was unavailable).",
      stale: "Directory data is out of date.",
      counts: { upstreamTotal: "People in directory", created: "Created", updated: "Updated", deactivated: "Deactivated", unmapped: "No sign-in account" },
      unmappedHint: "Has a record and can own or approve work, but cannot sign in.",
      errorDetail: "Error detail", notAvailable: "—",
  };
}

/** 英文通知发送状态文案。 */
function deliveryEnglish(): EnterpriseDeliveryStatusLabels {
  return {
    title: "Delivery status",
    statusLabels: { queued: "Queued", accepted: "Accepted", sent: "Sent", delivered: "Delivered", failed: "Failed", superseded: "Superseded" },
    statusExplanations: {
      queued: "Queued; not yet submitted to the notification service.",
      accepted: "Accepted by the notification service; awaiting send to DingTalk.",
      sent: "DingTalk accepted the message.",
      delivered: "Delivery receipt received.",
      failed: "Sending failed. Manual resend is not supported.",
      superseded: "Replaced by a newer reminder; will not be sent.",
    },
    acceptedAt: "Accepted at", sentAt: "Sent at", deliveredAt: "Delivered at", lastReconciledAt: "Last reconciled",
    providerMessageId: "Provider message ID", recipientCount: "Recipients", lastError: "Last error",
    unconfirmedHint: "No delivery receipt after 24 hours.",
    notAvailable: "—",
  };
}


function identityAndOnboardingChinese(): Pick<EnterpriseStaticLabelCatalog, "identity" | "permissionOnboarding" | "appAccess"> {
  return {
    identity: { admin: "管理员", user: "用户", guest: "游客", separator: "、" },
    permissionOnboarding: permissionOnboardingChinese(),
    appAccess: appAccessLabelsChinese(),
  };
}

function identityAndOnboardingEnglish(): Pick<EnterpriseStaticLabelCatalog, "identity" | "permissionOnboarding" | "appAccess"> {
  return {
    identity: { admin: "Administrator", user: "User", guest: "Guest", separator: ", " },
    permissionOnboarding: permissionOnboardingEnglish(),
    appAccess: appAccessLabelsEnglish(),
  };
}

function permissionOnboardingChinese(): EnterprisePermissionOnboardingLabels {
  return {
    title: "暂无权限",
    body: "已登录，但还没有本应用权限。",
    requestAccess: "申请权限",
    recheck: "重试",
    logout: "退出登录",
  };
}

function permissionOnboardingEnglish(): EnterprisePermissionOnboardingLabels {
  return {
    title: "No permissions yet",
    body: "Signed in, but you do not have permissions for this app yet.",
    requestAccess: "Request permission",
    recheck: "Retry",
    logout: "Sign out",
  };
}

function generalSettingsChinese(retry: string): EnterpriseGeneralSettingsLabels {
  return { title: "通用", description: "应用名称、副标题、Logo 与页脚。", loading: "正在加载通用设置", loadFailed: "通用设置加载失败", retry, localeTabs: { "zh-CN": "中文", en: "English" }, appTitle: "应用名称", subtitle: "副标题", footerHtml: "页脚", footerHtmlHint: "支持文字、链接和基本格式。{year} 会替换为当前年份。", logo: "Logo", logoHint: "PNG、JPEG 或 WebP，选择后裁剪。", logoUpload: "上传 Logo", logoUploadAction: "上传", logoReplace: "更换", logoRemove: "恢复默认", resetToDefault: "恢复默认", logoInvalid: "仅支持 PNG、JPEG 或 WebP 图片。", logoTooLarge: "图片不能超过 128 KB。", save: "保存", saving: "正在保存", saved: "通用设置已保存", saveFailed: "通用设置保存失败" };
}

function generalSettingsEnglish(retry: string): EnterpriseGeneralSettingsLabels {
  return { title: "General", description: "Application name, subtitle, logo and footer.", loading: "Loading general settings", loadFailed: "Failed to load general settings", retry, localeTabs: { "zh-CN": "中文", en: "English" }, appTitle: "Application name", subtitle: "Subtitle", footerHtml: "Footer", footerHtmlHint: "Supports text, links, and basic formatting. {year} is replaced with the current year.", logo: "Logo", logoHint: "PNG, JPEG or WebP; cropped after selection.", logoUpload: "Upload logo", logoUploadAction: "Upload", logoReplace: "Replace", logoRemove: "Reset to default", resetToDefault: "Reset to default", logoInvalid: "Only PNG, JPEG or WebP images are supported.", logoTooLarge: "The image must be 128 KB or smaller.", save: "Save", saving: "Saving", saved: "General settings saved", saveFailed: "Failed to save general settings" };
}

function appearanceSettingsChinese(retry: string): EnterpriseAppearanceSettingsLabels {
  return { title: "外观", description: "主题、密度与页脚。", visualTitle: "显示", tableDensity: "表格", rowSpacing: "行距", amountScale: AMOUNT_SCALE_LABEL_CATALOG["zh-CN"].label, amountScaleHint: AMOUNT_SCALE_LABEL_CATALOG["zh-CN"].hint, weightScale: WEIGHT_SCALE_LABEL_CATALOG["zh-CN"].label, weightScaleHint: WEIGHT_SCALE_LABEL_CATALOG["zh-CN"].hint, densityCompact: "紧凑", densityCozy: "适中", densityComfortable: "宽松", saving: "正在保存", saveFailed: "外观设置保存失败，请重试", showFooter: "显示页脚", globalLoadFailed: "全局外观设置加载失败", retry, globalSaved: "全局外观设置已保存", globalSaveFailed: "全局外观设置保存失败，请重试", theme: APPEARANCE_THEME_LABEL_CATALOG["zh-CN"] };
}

function appearanceSettingsEnglish(retry: string): EnterpriseAppearanceSettingsLabels {
  return { title: "Appearance", description: "Theme, density and footer.", visualTitle: "Display", tableDensity: "Table", rowSpacing: "Row spacing", amountScale: AMOUNT_SCALE_LABEL_CATALOG.en.label, amountScaleHint: AMOUNT_SCALE_LABEL_CATALOG.en.hint, weightScale: WEIGHT_SCALE_LABEL_CATALOG.en.label, weightScaleHint: WEIGHT_SCALE_LABEL_CATALOG.en.hint, densityCompact: "Compact", densityCozy: "Cozy", densityComfortable: "Comfortable", saving: "Saving", saveFailed: "Failed to save appearance settings. Try again.", showFooter: "Show footer", globalLoadFailed: "Failed to load global appearance settings", retry, globalSaved: "Global appearance settings saved", globalSaveFailed: "Failed to save global appearance settings. Try again.", theme: APPEARANCE_THEME_LABEL_CATALOG.en };
}

// 通知设置页(场景开关):开关是什么、托管意味着什么,与宿主是内部系统还是对客系统无关。
function notificationSettingsChinese(retry: string): NotificationSettingsLabels {
  return { title: "通知", description: "选择通知类型和渠道。", tabs: { mine: "我的通知", policy: "平台配置" }, policyDescription: "按角色设置默认。托管项成员不能改。", managed: "平台托管", managedTag: "由平台统一管理", columns: { scene: "通知场景", dingtalk: "钉钉", inApp: "站内通知" }, unsupported: "不支持", dingtalkUnavailable: "未配置钉钉，钉钉通知不会发送。", saveFailed: "保存失败，请重试。", loadFailed: "无法加载通知设置", retry, empty: "暂无可设置的通知", switchLabel: (scene, channel) => `${scene} · ${channel}`, channel: notificationChannelLabelsChinese() };
}

function notificationSettingsEnglish(retry: string): NotificationSettingsLabels {
  return { title: "Notifications", description: "Choose notification types and channels.", tabs: { mine: "My notifications", policy: "Platform settings" }, policyDescription: "Set defaults per role. Members cannot change managed items.", managed: "Platform managed", managedTag: "Managed by your organization", columns: { scene: "Notification", dingtalk: "DingTalk", inApp: "In-app" }, unsupported: "Not supported", dingtalkUnavailable: "DingTalk is not configured. DingTalk notifications will not be sent.", saveFailed: "Could not save. Try again.", loadFailed: "Could not load notification settings", retry, empty: "No notifications to configure", switchLabel: (scene, channel) => `${scene} · ${channel}`, channel: notificationChannelLabelsEnglish() };
}

function authorizationChinese(close: string, loading: string): EnterpriseAccessSettingsLabels["authorization"] {
  return { identityTitle: "工作账号登录", identityDescription: "工作账号身份与用户同步状态。", authorizationTitle: "权限服务授权", authorizationDescription: "业务权限与主体状态。", enabled: "已启用", disabled: "未启用", configured: "已配置", notConfigured: "未配置", credential: "应用凭据", clientSecret: "应用密钥", issuer: "登录服务地址", clientId: "应用标识", redirectUri: "回调地址", endpoint: "服务地址", appKey: "AppKey", principalMode: "主体模式", connectionTest: "测试连接", testing: "正在测试", connectionOk: "运行正常", connectionFailed: "连接失败", catalogTitle: "权限目录", catalogDescription: "可授权的权限点与数据范围。", permission: "权限", permissionCode: "权限代码", permissionName: "名称", scopes: "范围", risk: "风险", riskStandard: "标准", riskHigh: "高风险", status: "状态", snapshotsTitle: "用户授权", snapshotsDescription: "按用户刷新授权。", user: "用户", grants: "授权数", roles: "授权组", fetchedAt: "获取时间", refresh: "刷新", refreshAll: "全部刷新", refreshFailed: "部分用户刷新失败，请重试。", live: "生效中", expired: "已过期", manifestTitle: "应用声明", manifestDescription: "应用声明的能力与权限目录。", version: "版本", capabilities: "能力", permissions: "权限数", loading, loadFailed: "集成信息加载失败", empty: "暂无数据", myGrantsTitle: "我的授权", myGrantsDescription: "当前账号已获授的权限与数据范围。", scopeSelf: "仅本人", scopeManagedUsers: "指定成员", scopeAll: "全部可用数据", manifestExport: "导出应用声明", descriptorKeysTitle: "应用信息密钥", descriptorKeysDescription: "管理读取应用信息的凭据。", create: "创建", cancel: "取消", close, delete: "删除", disable: "停用", name: "名称", confirm: "确认", baseUrlGuide: "权限服务地址。", roleGroupSeparator: "、", notAvailable: "—", manifestFileName: "easyauth-manifest.json" };
}

function authorizationEnglish(close: string, loading: string): EnterpriseAccessSettingsLabels["authorization"] {
  return { identityTitle: "Work-account sign-in", identityDescription: "Work-account identity and user-sync status.", authorizationTitle: "Permissions service authorization", authorizationDescription: "Business permissions and subject status.", enabled: "Enabled", disabled: "Disabled", configured: "Configured", notConfigured: "Not configured", credential: "App credential", clientSecret: "Application secret", issuer: "Sign-in service URL", clientId: "Application ID", redirectUri: "Redirect URI", endpoint: "Endpoint", appKey: "App key", principalMode: "Subject mode", connectionTest: "Test connection", testing: "Testing", connectionOk: "Running normally", connectionFailed: "Connection failed", catalogTitle: "Permission catalog", catalogDescription: "Permissions and supported data scopes.", permission: "Permission", permissionCode: "Permission code", permissionName: "Name", scopes: "Scopes", risk: "Risk", riskStandard: "Standard", riskHigh: "High", status: "Status", snapshotsTitle: "User grants", snapshotsDescription: "Refresh grants per user.", user: "User", grants: "Grants", roles: "Role groups", fetchedAt: "Fetched at", refresh: "Refresh", refreshAll: "Refresh all", refreshFailed: "Some users could not be refreshed. Try again.", live: "In effect", expired: "Expired", manifestTitle: "Application declaration", manifestDescription: "Capabilities and permissions declared by this application.", version: "Version", capabilities: "Capabilities", permissions: "Permissions", loading, loadFailed: "Failed to load integration data", empty: "No data", myGrantsTitle: "My grants", myGrantsDescription: "Permissions and data scopes issued to this account.", scopeSelf: "Self", scopeManagedUsers: "Managed users", scopeAll: "All permitted data", manifestExport: "Export declaration", descriptorKeysTitle: "Application info keys", descriptorKeysDescription: "Manage credentials used to read the application information.", create: "Create", cancel: "Cancel", close, delete: "Delete", disable: "Disable", name: "Name", confirm: "Confirm", baseUrlGuide: "Permissions service URL.", roleGroupSeparator: ", ", notAvailable: "—", manifestFileName: "easyauth-manifest.json" };
}

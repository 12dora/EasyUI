import type {
  EnterpriseAccessSettingsAdapter,
  EnterpriseAuthorizationAdapter,
  EnterpriseDescriptorKey,
  EnterpriseDirectorySettingsValue,
  EnterpriseDirectorySyncResult,
  EnterpriseEasyAuthConfigurationValue,
  EnterpriseGeneralSettingsAdapter,
  EnterpriseGeneralSettingsValue,
  EnterpriseOidcConfigurationValue,
  EnterprisePasskeyItem,
  EnterprisePermissionCatalogItem,
  EnterprisePermissionSnapshot,
  EnterpriseSecurityAdapter,
} from "@easy-enterprise/ui/enterprise";

import { delay, failAfter, minutesFromNow } from "./enterprise-fixtures";

/*
 * 假后端:全部在内存里,约 300ms 后返回。陈列页在模块顶层或 useState 初始化里创建一次,
 * 保证适配器引用稳定(组件把 adapter 放进 effect 依赖,引用一变就会重新加载)。
 */

/* ---------- 授权工作台 ---------- */

const CATALOG_ITEMS: readonly EnterprisePermissionCatalogItem[] = [
  { code: "contract.read", nameZh: "查看合同", nameEn: "View contracts", domain: "sales", resource: "contract", action: "read", supportedScopes: ["SELF", "MANAGED_USERS", "ALL"], riskLevel: "standard", active: true },
  { code: "contract.approve", nameZh: "审批合同", nameEn: "Approve contracts", domain: "sales", resource: "contract", action: "approve", supportedScopes: ["MANAGED_USERS", "ALL"], riskLevel: "high", active: true },
  { code: "customer.export", nameZh: "导出客户", nameEn: "Export customers", domain: "sales", resource: "customer", action: "export", supportedScopes: ["ALL"], riskLevel: "high", active: true },
  { code: "report.read", nameZh: "查看报表", nameEn: "View reports", domain: "report", resource: "report", action: "read", supportedScopes: ["SELF", "ALL"], riskLevel: "standard", active: false },
];

function snapshot(userId: string, displayName: string, grantCount: number, expired = false): EnterprisePermissionSnapshot {
  return {
    userId,
    displayName,
    grantCount,
    snapshotVersion: `v${grantCount}`,
    roleGroups: grantCount > 5 ? ["销售主管", "合同审批"] : ["销售专员"],
    fetchedAt: minutesFromNow(expired ? -60 * 30 : -12),
    expiresAt: minutesFromNow(expired ? -60 * 6 : 60 * 6),
    expired,
  };
}

const SNAPSHOTS: readonly EnterprisePermissionSnapshot[] = [
  snapshot("u-wangxm", "王小明", 12),
  snapshot("u-zhangsan", "张三", 4),
  snapshot("u-lisi", "李四", 6, true),
];

const INITIAL_KEYS: readonly EnterpriseDescriptorKey[] = [
  { id: "k1", name: "运维巡检", tokenPrefix: "eak_3f9a", active: true, lastUsedAt: minutesFromNow(-30), createdAt: minutesFromNow(-60 * 24 * 40) },
  { id: "k2", name: "旧版同步脚本", tokenPrefix: "eak_81c2", active: false, lastUsedAt: null, createdAt: minutesFromNow(-60 * 24 * 200) },
];

export interface FakeAdapterOptions {
  /** 首次加载即失败,用来演示出错态。 */
  failLoad?: boolean;
}

export function createAuthorizationAdapter(options: FakeAdapterOptions = {}): EnterpriseAuthorizationAdapter {
  let keys: EnterpriseDescriptorKey[] = [...INITIAL_KEYS];
  const load = <T>(value: T) => (options.failLoad ? failAfter("加载失败") : delay(value));
  return {
    loadIdentity: () => load({ enabled: true, issuer: "https://sso.example.com/application/o/app-a/", clientId: "app-a-web", redirectUri: "https://app-a.example.com/auth/oidc/callback", hasClientSecret: true }),
    loadStatus: () =>
      load({
        easyauth: { configured: true, hasCredential: true, baseUrl: "https://auth.example.com", appKey: "example-app", authMode: "static_app_token", timeoutSeconds: 5 },
        principal: { configured: true, mode: "oidc_subject" },
        catalog: { configured: true, activeCount: 3, totalCount: 4 },
        snapshots: { configured: true, total: 3, expired: 1, latestFetchedAt: minutesFromNow(-12) },
      }),
    testConnection: () => delay({ ok: true, latencyMs: 42, snapshotVersion: "v12", grantCount: 12 }),
    loadCatalog: () => load(CATALOG_ITEMS),
    loadSnapshots: () => load(SNAPSHOTS),
    refreshSnapshot: (userId) => {
      const current = SNAPSHOTS.find((item) => item.userId === userId) ?? SNAPSHOTS[0]!;
      return delay({ ...current, expired: false, fetchedAt: new Date().toISOString(), expiresAt: minutesFromNow(60 * 6) });
    },
    loadManifest: () => load({ appKey: "example-app", name: "客户管理", version: "3", capabilities: ["descriptor", "webhook"], permissions: CATALOG_ITEMS }),
    loadMyGrants: () => load([{ permissionCode: "contract.read", dataScope: "ALL" as const }, { permissionCode: "contract.approve", dataScope: "MANAGED_USERS" as const }]),
    loadDescriptorKeys: () => load(keys),
    createDescriptorKey: (name) => {
      const key: EnterpriseDescriptorKey = { id: `k${keys.length + 1}`, name, tokenPrefix: "eak_new0", active: true, lastUsedAt: null, createdAt: new Date().toISOString() };
      keys = [...keys, key];
      return delay({ key, token: "eak_new0.demo-token-shown-once" });
    },
    updateDescriptorKey: (id, active) => {
      keys = keys.map((item) => (item.id === id ? { ...item, active } : item));
      return delay(keys.find((item) => item.id === id) ?? INITIAL_KEYS[0]!);
    },
    deleteDescriptorKey: (id) => {
      keys = keys.filter((item) => item.id !== id);
      return delay(undefined);
    },
  };
}

/* ---------- 登录与权限 ---------- */

export const OIDC_VALUE: EnterpriseOidcConfigurationValue = {
  enabled: true,
  issuer: "https://sso.example.com/application/o/app-a/",
  authorizationEndpoint: "https://sso.example.com/application/o/authorize/",
  tokenEndpoint: "https://sso.example.com/application/o/token/",
  jwksUri: "https://sso.example.com/application/o/app-a/jwks/",
  userinfoEndpoint: "https://sso.example.com/application/o/userinfo/",
  clientId: "app-a-web",
  hasClientSecret: true,
  scopes: "openid profile email",
  redirectBaseUrl: "https://app-a.example.com",
  redirectUri: "https://app-a.example.com/auth/oidc/callback",
  frontendBaseUrl: "https://app-a.example.com",
  serverBaseUrl: "https://app-a.example.com/api",
};

export const EASYAUTH_VALUE: EnterpriseEasyAuthConfigurationValue = {
  baseUrl: "https://auth.example.com",
  appKey: "example-app",
  hasCredential: true,
  hasWebhookSecret: false,
  permissionRequestUrl: "https://auth.example.com/apply?app=example-app",
};

export const SYNC_COMPLETED: EnterpriseDirectorySyncResult = {
  status: "completed",
  at: minutesFromNow(-25),
  authoritative: true,
  complete: true,
  stale: false,
  upstreamTotal: 186,
  created: 3,
  updated: 11,
  deactivated: 1,
  unmapped: 4,
  summary: "已同步 186 人",
};

export const SYNC_FAILED: EnterpriseDirectorySyncResult = {
  status: "failed",
  at: minutesFromNow(-5),
  authoritative: false,
  complete: false,
  stale: false,
  upstreamTotal: 0,
  created: 0,
  updated: 0,
  deactivated: 0,
  unmapped: 0,
  summary: "目录服务无响应",
  errorDetail: "GET /directory/users 超时(10s)",
};

export const DIRECTORY_VALUE: EnterpriseDirectorySettingsValue = {
  enabled: true,
  baseUrl: "https://auth.example.com",
  appKey: "example-directory",
  hasCredential: true,
  authMode: "static_app_token",
  syncIntervalMinutes: 30,
  lastSync: SYNC_COMPLETED,
};

export function createAccessAdapter(options: FakeAdapterOptions = {}): EnterpriseAccessSettingsAdapter {
  let oidc = OIDC_VALUE;
  let easyAuth = EASYAUTH_VALUE;
  let directory = DIRECTORY_VALUE;
  const load = <T>(value: T) => (options.failLoad ? failAfter("加载失败") : delay(value));
  return {
    ...createAuthorizationAdapter(options),
    easyAuthConnectionEditable: true,
    loadOidcSettings: () => load(oidc),
    saveOidcSettings: (value, secrets) => {
      oidc = { ...value, hasClientSecret: secrets.clientSecret === undefined ? value.hasClientSecret : secrets.clientSecret !== "" };
      return delay(oidc);
    },
    loadEasyAuthSettings: () => load(easyAuth),
    saveEasyAuthSettings: (value, secrets) => {
      easyAuth = {
        ...value,
        hasCredential: secrets.credential === undefined ? value.hasCredential : secrets.credential !== "",
        hasWebhookSecret: secrets.webhookSecret === undefined ? value.hasWebhookSecret : secrets.webhookSecret !== "",
      };
      return delay(easyAuth);
    },
    discoverIdentity: (issuer) =>
      delay({ ok: true, issuer, authorizationEndpoint: oidc.authorizationEndpoint, tokenEndpoint: oidc.tokenEndpoint, jwksUri: oidc.jwksUri, userinfoEndpoint: oidc.userinfoEndpoint }),
    testIdentityConnection: () => delay({ ok: true, latencyMs: 63, summary: "登录服务连接正常" }),
    loadDirectorySettings: () => load(directory),
    saveDirectorySettings: (value, credential) => {
      directory = { ...value, hasCredential: credential === undefined ? value.hasCredential : credential !== "" };
      return delay(directory);
    },
    testDirectory: () => delay({ ok: true, latencyMs: 88, summary: "目录服务连接正常" }),
    syncDirectory: () => {
      directory = { ...directory, lastSync: { ...SYNC_COMPLETED, at: new Date().toISOString() } };
      return delay(directory.lastSync ?? SYNC_COMPLETED);
    },
  };
}

/* ---------- 账号安全 ---------- */

const PASSKEYS: readonly EnterprisePasskeyItem[] = [
  { id: "pk1", name: "MacBook 指纹", createdAt: minutesFromNow(-60 * 24 * 30), lastUsedAt: minutesFromNow(-60 * 3) },
  { id: "pk2", name: null, createdAt: minutesFromNow(-60 * 24 * 90), lastUsedAt: null },
];

/**
 * 不实现 begin/completePasskeyRegistration:陈列站不该真的唤起浏览器的通行密钥对话框,
 * 「添加」按钮因此呈不可用态。修改密码时当前密码填 0000 可模拟失败。
 */
export function createSecurityAdapter(options: FakeAdapterOptions = {}): EnterpriseSecurityAdapter {
  let totpEnabled = false;
  let passkeys = [...PASSKEYS];
  return {
    changePassword: (currentPassword) => (currentPassword === "0000" ? failAfter("当前密码错误") : delay(undefined)),
    loadTotpStatus: () => (options.failLoad ? failAfter("加载失败") : delay({ enabled: totpEnabled })),
    beginTotp: () => delay({ secret: "JBSWY3DPEHPK3PXP", otpauthUri: "otpauth://totp/%E4%BC%81%E4%B8%9A%E7%AE%A1%E7%90%86%E5%B9%B3%E5%8F%B0:wangxm?secret=JBSWY3DPEHPK3PXP&issuer=demo" }),
    confirmTotp: () => {
      totpEnabled = true;
      return delay(undefined);
    },
    disableTotp: () => {
      totpEnabled = false;
      return delay(undefined);
    },
    loadPasskeys: () => (options.failLoad ? failAfter("加载失败") : delay(passkeys)),
    deletePasskey: (id) => {
      passkeys = passkeys.filter((item) => item.id !== id);
      return delay(undefined);
    },
  };
}

/* ---------- 通用设置 ---------- */

export const GENERAL_VALUE: EnterpriseGeneralSettingsValue = {
  titleZh: "企业管理平台",
  titleEn: "Enterprise Console",
  subtitleZh: "华东事业部",
  subtitleEn: "East China",
  footerHtmlZh: '© {year} 企业管理平台 · <a href="#/help">帮助中心</a>',
  footerHtmlEn: '© {year} Enterprise Console · <a href="#/help">Help</a>',
  logoDataUrl: null,
  showFooter: true,
};

export function createGeneralSettingsAdapter(options: FakeAdapterOptions = {}): EnterpriseGeneralSettingsAdapter {
  let value = GENERAL_VALUE;
  return {
    load: () => (options.failLoad ? failAfter("加载失败") : delay(value)),
    save: (next) => {
      value = next;
      return delay(value);
    },
  };
}

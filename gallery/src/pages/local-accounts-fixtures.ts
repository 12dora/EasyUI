import type {
  EnterpriseLocalAccountsAdapter,
  EnterpriseLocalAccountsLabels,
  LocalAccountDetail,
  LocalAccountSummary,
  LocalAccountsPermissionCatalogItem,
} from "@easy-enterprise/ui/enterprise-local-accounts";

import { delay, failAfter, minutesFromNow } from "./enterprise-fixtures";

/*
 * 本地账户页的文案与内存假后端。文案与默认宿主模板同一份中文。
 */

export const LOCAL_ACCOUNTS_LABELS: EnterpriseLocalAccountsLabels = {
  title: "本地账户",
  description: "创建与管理本地应急账户及其权限。",
  permissionDenied: "当前账号没有查看本地账户的权限。",
  loading: "正在加载",
  loadFailed: "本地账户加载失败",
  empty: "暂无本地账户",
  retry: "重试",
  searchPlaceholder: "搜索用户名或邮箱",
  search: "搜索",
  create: "创建账户",
  refresh: "刷新",
  username: "用户名",
  email: "邮箱",
  password: "密码",
  status: "状态",
  permissions: "权限",
  actions: "操作",
  active: "启用",
  inactive: "已停用",
  admin: "管理员",
  totpEnabled: "已开二次验证",
  mustChangePassword: "待改密",
  expired: "已过期",
  permissionCount: (count) => `${count}`,
  createTitle: "创建本地账户",
  editTitle: "编辑本地账户",
  save: "保存",
  cancel: "取消",
  close: "关闭",
  generatePassword: "随机生成",
  copyPassword: "复制",
  passwordCopied: "密码已复制",
  copyFailed: "复制密码失败",
  mustChangePasswordFirstLogin: "首次登录强制修改密码",
  isAdmin: "管理员",
  isAdminHint: "管理员拥有全部权限，不单独存储授权列表。",
  permissionPickerTitle: "权限管理",
  expandAll: "全部展开",
  collapseAll: "全部折叠",
  selectAll: "全选",
  selectNone: "全不选",
  permissionGroupLabels: {
    accounts: "账户",
    auth: "认证",
    authz: "授权",
    identity: "身份集成",
    notification: "通知",
    ops: "运维",
    settings: "设置",
    system: "系统",
    other: "其他",
  },
  permissionPickerAdminNote: "管理员账户拥有全部权限，无法编辑单项授权。",
  permissionPickerEmpty: "当前权限目录为空。",
  permissionPickerBaselineHint: "自助基线权限，所有本地账户默认拥有",
  permissionCatalogLoadFailed: "权限目录加载失败",
  permissionNotGrantable: "不可授予本地用户",
  permissionHighRisk: "高风险",
  scopeLabel: "作用域",
  copyGrantsFrom: "从已有账户复制授权",
  copyGrantsFromPlaceholder: "选择账户…",
  copyGrantsFromSuccess: "授权已导入",
  copyGrantsFromFailed: "导入授权失败",
  grantsConflict: "授权已被他人修改，请刷新后重试。",
  expiresAt: "有效期",
  expiresAtHint: "留空表示永久有效。超级管理员账户不可设置有效期。",
  expiresAtPermanent: "永久",
  clearExpiry: "清除有效期",
  passwordReceiptTitle: "一次性密码交接",
  passwordReceiptHint: "请立即复制并交给账户使用者。关闭后应用无法再读取系统剪贴板。",
  passwordReceiptConfirm: "我已复制密码",
  createSuccess: "本地账户已创建",
  createFailed: "创建本地账户失败",
  updateSuccess: "账户已更新",
  updateFailed: "更新账户失败",
  delete: "删除账户",
  deleteConfirm: "确定永久删除此本地账户？",
  deleteSuccess: "本地账户已删除",
  deleteFailed: "删除本地账户失败",
  activate: "启用",
  deactivate: "停用",
  statusUpdateSuccess: "账户状态已更新",
  statusUpdateFailed: "更新账户状态失败",
  resetPasswordTitle: "重置密码",
  resetPassword: "重置密码",
  resetPasswordSuccess: "密码已重置",
  resetPasswordFailed: "重置密码失败",
  disableTotp: "解除二次验证",
  disableTotpConfirm: "确定解除此账户的二次验证？",
  disableTotpSuccess: "二次验证已解除",
  disableTotpFailed: "解除二次验证失败",
  promoteAdmin: "升为超管",
  demoteAdmin: "取消超管",
  adminUpdateSuccess: "管理员状态已更新",
  adminUpdateFailed: "更新管理员状态失败",
  savePermissions: "保存权限",
  permissionsSuccess: "权限已更新",
  permissionsFailed: "更新权限失败",
  usernameRequired: "请输入用户名",
  passwordRequired: "请输入密码",
  profileSection: "资料",
  dangerSection: "危险操作",
  open: "打开",
  notAvailable: "—",
};

export const BASELINE_PERMISSIONS: readonly string[] = ["account.self.read", "account.self.password"];

export const CURRENT_ACCOUNT_ID = "la-admin";

const CATALOG_ITEMS: readonly LocalAccountsPermissionCatalogItem[] = [
  { code: "account.self.read", nameZh: "查看本人资料", nameEn: "View own profile", groupKey: "accounts", riskLevel: "standard", supportedScopes: ["SELF"], grantableScopes: ["SELF"] },
  { code: "account.self.password", nameZh: "修改本人密码", nameEn: "Change own password", groupKey: "accounts", riskLevel: "standard", supportedScopes: ["SELF"], grantableScopes: ["SELF"] },
  { code: "accounts.local.view", nameZh: "查看本地账户", nameEn: "View local accounts", groupKey: "accounts", riskLevel: "standard", supportedScopes: ["ALL"], grantableScopes: ["ALL"] },
  { code: "accounts.local.manage", nameZh: "管理本地账户", nameEn: "Manage local accounts", groupKey: "accounts", riskLevel: "high", supportedScopes: ["ALL"], grantableScopes: ["ALL"] },
  { code: "settings.app_setting.update", nameZh: "修改全局设置", nameEn: "Update global settings", groupKey: "settings", riskLevel: "high", supportedScopes: ["ALL"], grantableScopes: ["ALL"] },
  { code: "notification.policy.manage", nameZh: "管理通知策略", nameEn: "Manage notification policy", groupKey: "notification", riskLevel: "standard", supportedScopes: ["ALL"], grantableScopes: ["ALL"] },
  { code: "authz.snapshot.refresh", nameZh: "刷新用户授权", nameEn: "Refresh user grants", groupKey: "authz", riskLevel: "standard", supportedScopes: ["SELF", "ALL"], grantableScopes: ["SELF", "ALL"] },
  { code: "ops.audit.export", nameZh: "导出审计日志", nameEn: "Export audit log", groupKey: "ops", riskLevel: "high", supportedScopes: ["MANAGED_USERS"], grantableScopes: [] },
];

function account(id: string, username: string, patch: Partial<LocalAccountDetail> = {}): LocalAccountDetail {
  return {
    id,
    username,
    email: `${username}@example.com`,
    active: true,
    isAdmin: false,
    totpEnabled: false,
    passkeyCount: 0,
    mustChangePassword: false,
    permissionCount: 0,
    expiresAt: null,
    expired: false,
    createdAt: minutesFromNow(-60 * 24 * 60),
    uiLocale: "zh-CN",
    permissions: [],
    baselinePermissions: [...BASELINE_PERMISSIONS],
    localGrantsVersion: 1,
    ...patch,
  };
}

const INITIAL_ACCOUNTS: readonly LocalAccountDetail[] = [
  account(CURRENT_ACCOUNT_ID, "admin", { isAdmin: true, totpEnabled: true, passkeyCount: 1, email: null }),
  account("la-ops", "ops-wang", { permissions: [{ code: "accounts.local.view", scope: "ALL" }, { code: "authz.snapshot.refresh", scope: "ALL" }], permissionCount: 2, totpEnabled: true }),
  account("la-audit", "audit-zhang", { permissions: [{ code: "notification.policy.manage", scope: "ALL" }], permissionCount: 1, expiresAt: minutesFromNow(60 * 24 * 14) }),
  account("la-temp", "temp-li", { active: false, mustChangePassword: true, expiresAt: minutesFromNow(-60 * 24), expired: true }),
];

/** 列表接口只回摘要字段,详情字段留给 getAccount。 */
function summaryOf(detail: LocalAccountDetail): LocalAccountSummary {
  const { id, username, email, active, isAdmin, totpEnabled, passkeyCount, mustChangePassword, permissionCount, expiresAt, expired, createdAt } = detail;
  return { id, username, email, active, isAdmin, totpEnabled, passkeyCount, mustChangePassword, permissionCount, expiresAt, expired, createdAt };
}

export interface LocalAccountsAdapterOptions {
  failLoad?: boolean;
  empty?: boolean;
}

/** 增删改都落在内存里;创建 / 重置密码后组件会弹出一次性密码交接框。 */
export function createLocalAccountsAdapter(options: LocalAccountsAdapterOptions = {}): EnterpriseLocalAccountsAdapter {
  let accounts: LocalAccountDetail[] = options.empty ? [] : [...INITIAL_ACCOUNTS];
  const find = (id: string) => accounts.find((item) => item.id === id) ?? INITIAL_ACCOUNTS[0]!;
  const replace = (id: string, patch: Partial<LocalAccountDetail>) => {
    accounts = accounts.map((item) => (item.id === id ? { ...item, ...patch } : item));
    return find(id);
  };
  return {
    listAccounts: (params) => {
      if (options.failLoad) return failAfter("加载失败");
      const keyword = params?.search?.trim().toLowerCase() ?? "";
      const matched = accounts.filter((item) => !keyword || item.username.includes(keyword) || (item.email ?? "").includes(keyword)).map(summaryOf);
      // 演示服务端分页:给了 page / pageSize 只回一页;不给(复制权限下拉)回全部。
      const size = params?.pageSize ?? matched.length;
      const start = ((params?.page ?? 1) - 1) * size;
      return delay({ data: matched.slice(start, start + size), meta: { total: matched.length } });
    },
    getAccount: (id) => delay(find(id)),
    createAccount: (input) => {
      const permissions = input.permissions ?? [];
      const created = account(`la-${accounts.length + 1}`, input.username, {
        email: input.email ?? null,
        isAdmin: input.isAdmin ?? false,
        mustChangePassword: input.mustChangePassword ?? true,
        expiresAt: input.expiresAt ?? null,
        permissions,
        permissionCount: permissions.length,
        createdAt: new Date().toISOString(),
      });
      accounts = [...accounts, created];
      return delay(created);
    },
    updateAccount: (id, patch) => delay(replace(id, { ...patch, expired: false })),
    deleteAccount: (id) => {
      accounts = accounts.filter((item) => item.id !== id);
      return delay(undefined);
    },
    resetPassword: (id, input) => {
      replace(id, { mustChangePassword: input.mustChangePassword ?? true });
      return delay(undefined);
    },
    setPermissions: (id, input) =>
      delay(replace(id, { permissions: input.permissions, permissionCount: input.permissions.length, localGrantsVersion: input.expectedVersion + 1 })),
    disableTotp: (id) => {
      replace(id, { totpEnabled: false });
      return delay(undefined);
    },
    loadPermissionCatalog: () => delay(CATALOG_ITEMS),
  };
}

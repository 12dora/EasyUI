import {
  isCapabilitiesAccountIdReady,
  isSelfAccount,
  isSelfDangerLocked,
  isTargetReadOnlyForOperator,
} from "./grants";
import type {
  EnterpriseLocalAccountsCapabilities,
  LocalAccountDetail,
  LocalAccountsPermissionCatalogItem,
} from "./types";

export type EditDrawerAccessInput = {
  accountId: string | null;
  detail: LocalAccountDetail | null;
  canManage: boolean;
  capabilities: EnterpriseLocalAccountsCapabilities;
  catalog: readonly LocalAccountsPermissionCatalogItem[];
  catalogLoaded: boolean;
  catalogFailed: boolean;
  catalogLoading: boolean;
  baselinePermissions: readonly string[];
};

export type EditDrawerAccess = {
  effectiveBaseline: readonly string[];
  formDisabled: boolean;
  selfDangerLocked: boolean;
  showSavePermissions: boolean;
  showExpiryEditor: boolean;
  showAdminToggle: boolean;
};

/** 目标账户是否对当前操作者只读(目录/能力未就绪时非超管一律只读)。 */
function computeTargetReadOnly(input: EditDrawerAccessInput, capabilitiesReady: boolean): boolean {
  const { detail, capabilities, catalog } = input;
  if (!detail) return false;
  // Catalog must be successfully loaded before high-grant privileged targets can be
  // detected. While loading or after error, non-superadmins treat every target as read-only.
  // Empty/absent accountId is likewise capabilities-not-ready: non-superadmin locks all
  // rows (self-lockout cannot be computed); superadmin only loses self-exempt actions.
  const catalogReady = input.catalogLoaded && !input.catalogFailed && !input.catalogLoading;
  return isTargetReadOnlyForOperator(
    capabilities.isLocalSuperadmin,
    detail,
    catalog,
    catalogReady,
    capabilitiesReady,
  );
}

/** 账户详情自带基线优先,否则沿用外部传入的基线。 */
function resolveEffectiveBaseline(
  detail: LocalAccountDetail | null,
  baselinePermissions: readonly string[],
): readonly string[] {
  return detail?.baselinePermissions?.length ? detail.baselinePermissions : baselinePermissions;
}

/** 汇总编辑抽屉的禁用/显隐判定(从 EditAccountDrawer 拆出,口径不变)。 */
export function computeEditDrawerAccess(input: EditDrawerAccessInput): EditDrawerAccess {
  const { detail, capabilities } = input;
  const rowId = detail?.id ?? input.accountId;
  const isSelf = isSelfAccount(capabilities.accountId, rowId);
  const capabilitiesReady = isCapabilitiesAccountIdReady(capabilities.accountId);
  const targetReadOnly = computeTargetReadOnly(input, capabilitiesReady);
  // Superadmin self-exempt controls require a known accountId; without it every
  // row could be self, so hide promote/demote and expiry editors.
  const superadminEditable = capabilities.isLocalSuperadmin && capabilitiesReady && Boolean(detail) && !isSelf;
  const isAdminTarget = Boolean(detail?.isAdmin);
  return {
    effectiveBaseline: resolveEffectiveBaseline(detail, input.baselinePermissions),
    formDisabled: !input.canManage || targetReadOnly,
    selfDangerLocked: isSelfDangerLocked(capabilities.accountId, rowId),
    showSavePermissions: Boolean(detail) && !isAdminTarget,
    showExpiryEditor: superadminEditable && !isAdminTarget,
    showAdminToggle: superadminEditable,
  };
}

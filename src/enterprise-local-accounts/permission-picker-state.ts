"use client";

import { useState } from "react";
import {
  defaultScopeForCode,
  hasGrant,
  removeGrant,
  setGrant,
  stripBaselinePermissions,
} from "./grants";
import { filterImportedGrants, isToggleable } from "./permission-picker-helpers";
import type {
  EnterpriseLocalAccountsAdapter,
  LocalAccountSummary,
  LocalAccountsPermissionCatalogItem,
  LocalGrant,
} from "./types";

export type GrantActions = {
  toggleGrant: (item: LocalAccountsPermissionCatalogItem, checked: boolean) => void;
  changeScope: (item: LocalAccountsPermissionCatalogItem, scope: string) => void;
  grantAll: (items: readonly LocalAccountsPermissionCatalogItem[]) => void;
  revokeAll: (items: readonly LocalAccountsPermissionCatalogItem[]) => void;
};

/** 勾选/作用域/批量授予与撤销:全部经 onChange 回写,并剔除基线权限。 */
export function useGrantActions({
  value,
  onChange,
  baselinePermissions,
  baselineSet,
  locked,
  isLocalSuperadmin,
}: {
  value: LocalGrant[];
  onChange: (next: LocalGrant[]) => void;
  baselinePermissions: readonly string[];
  baselineSet: ReadonlySet<string>;
  locked: boolean;
  isLocalSuperadmin: boolean;
}): GrantActions {
  function toggleGrant(item: LocalAccountsPermissionCatalogItem, checked: boolean) {
    if (locked || !isToggleable(item, baselineSet, isLocalSuperadmin)) return;
    if (checked) {
      const scope = defaultScopeForCode(item);
      if (!scope) return;
      onChange(setGrant(value, item.code, scope, baselinePermissions));
    } else {
      onChange(removeGrant(value, item.code, baselinePermissions));
    }
  }

  function changeScope(item: LocalAccountsPermissionCatalogItem, scope: string) {
    if (baselineSet.has(item.code) || locked) return;
    if (!hasGrant(value, item.code)) return;
    onChange(setGrant(value, item.code, scope, baselinePermissions));
  }

  /** 批量授予:保留已有作用域,缺失的按默认作用域补齐。 */
  function grantAll(items: readonly LocalAccountsPermissionCatalogItem[]) {
    if (locked) return;
    const next = [...value];
    for (const item of items) {
      if (hasGrant(next, item.code)) continue;
      const scope = defaultScopeForCode(item);
      if (!scope) continue;
      next.push({ code: item.code, scope });
    }
    onChange(stripBaselinePermissions(next, baselinePermissions));
  }

  function revokeAll(items: readonly LocalAccountsPermissionCatalogItem[]) {
    if (locked) return;
    const codes = new Set(items.map((item) => item.code));
    onChange(
      stripBaselinePermissions(
        value.filter((grant) => !codes.has(grant.code)),
        baselinePermissions,
      ),
    );
  }

  return { toggleGrant, changeScope, grantAll, revokeAll };
}

export type CopyGrantsState = {
  copySourceId: string | undefined;
  copyOptions: LocalAccountSummary[];
  copyLoading: boolean;
  copyError: boolean;
  ensureCopyOptions: () => Promise<void>;
  importFrom: (accountId: string) => Promise<void>;
  clearCopySource: () => void;
};

/** 「从已有账号复制权限」:按需拉取候选账号,选中后读取其授权并白名单过滤。 */
export function useCopyGrants({
  adapter,
  excludeAccountId,
  locked,
  catalog,
  baselinePermissions,
  isLocalSuperadmin,
  onChange,
}: {
  adapter?: EnterpriseLocalAccountsAdapter;
  excludeAccountId?: string | null;
  locked: boolean;
  catalog: readonly LocalAccountsPermissionCatalogItem[];
  baselinePermissions: readonly string[];
  isLocalSuperadmin: boolean;
  onChange: (next: LocalGrant[]) => void;
}): CopyGrantsState {
  const [copySourceId, setCopySourceId] = useState<string | undefined>(undefined);
  const [copyOptions, setCopyOptions] = useState<LocalAccountSummary[]>([]);
  const [copyLoading, setCopyLoading] = useState(false);
  const [copyError, setCopyError] = useState(false);

  async function ensureCopyOptions() {
    if (!adapter || copyOptions.length > 0 || copyLoading) return;
    setCopyLoading(true);
    setCopyError(false);
    try {
      const result = await adapter.listAccounts();
      setCopyOptions(result.data.filter((row) => !row.isAdmin && row.id !== excludeAccountId));
    } catch {
      setCopyError(true);
      setCopyOptions([]);
    } finally {
      setCopyLoading(false);
    }
  }

  async function importFrom(accountId: string) {
    if (!adapter || locked) return;
    setCopySourceId(accountId);
    try {
      const detail = await adapter.getAccount(accountId);
      const baseline =
        detail.baselinePermissions?.length > 0 ? detail.baselinePermissions : baselinePermissions;
      const next = stripBaselinePermissions(detail.permissions ?? [], baseline);
      onChange(filterImportedGrants(next, catalog, isLocalSuperadmin));
    } catch {
      setCopyError(true);
    }
  }

  function clearCopySource() {
    setCopySourceId(undefined);
  }

  return { copySourceId, copyOptions, copyLoading, copyError, ensureCopyOptions, importFrom, clearCopySource };
}

"use client";

import { Select, Typography, type GetRef } from "antd";
import { useMemo, useState } from "react";
import { useOwnedInputAutoComplete } from "../autocomplete-default";
import { Button } from "../primitives/button";
import { InlineNotice } from "../primitives/inline-notice";
import { buildCatalogGroupTree, flattenGroupKeys, hasGrant, type CatalogGroupNode } from "./grants";
import { collectSubtreeItems, isToggleable } from "./permission-picker-helpers";
import { useCopyGrants, useGrantActions, type CopyGrantsState, type GrantActions } from "./permission-picker-state";
import { CatalogGroupBlock } from "./permission-picker-tree";
import type {
  EnterpriseLocalAccountsAdapter,
  EnterpriseLocalAccountsLabels,
  LocalAccountsPermissionCatalogItem,
  LocalGrant,
} from "./types";

type PermissionPickerProps = {
  labels: EnterpriseLocalAccountsLabels;
  locale: string;
  catalog: readonly LocalAccountsPermissionCatalogItem[];
  catalogFailed?: boolean;
  catalogLoading?: boolean;
  baselinePermissions: readonly string[];
  value: LocalGrant[];
  onChange: (next: LocalGrant[]) => void;
  disabled?: boolean;
  adminLocked?: boolean;
  isLocalSuperadmin: boolean;
  onRetryCatalog?: () => void;
  /** When provided with showCopyFrom, renders the "copy grants from existing account" importer. */
  adapter?: EnterpriseLocalAccountsAdapter;
  excludeAccountId?: string | null;
  showCopyFrom?: boolean;
  /** 页面 testId:选择器 `${testId}-permission-picker`,子部件 `${testId}-perm-*` / `${testId}-copy-grants*` / `${testId}-catalog-error`。 */
  testId: string;
};

/** 折叠状态:默认全部展开(目录规模小,信息一屏可扫;也与既有 e2e 预期一致)。 */
function useCollapsedGroups(groupKeys: readonly string[]) {
  const [collapsedKeys, setCollapsedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const anyCollapsed = groupKeys.some((key) => collapsedKeys.has(key));

  function toggleAllGroups() {
    setCollapsedKeys(anyCollapsed ? new Set() : new Set(groupKeys));
  }

  function toggleGroupCollapsed(key: string) {
    setCollapsedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return { collapsedKeys, anyCollapsed, toggleAllGroups, toggleGroupCollapsed };
}

/** 标题行:计数 + 全选/全不选/展开收起。 */
function PickerHeader({
  labels,
  showControls,
  locked,
  selectedCount,
  toggleableItems,
  anyCollapsed,
  actions,
  onToggleAllGroups,
  testId,
}: {
  labels: EnterpriseLocalAccountsLabels;
  showControls: boolean;
  locked: boolean;
  selectedCount: number;
  toggleableItems: LocalAccountsPermissionCatalogItem[];
  anyCollapsed: boolean;
  actions: GrantActions;
  onToggleAllGroups: () => void;
  testId: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <span className="inline-flex items-baseline gap-2">
        <span className="text-body font-semibold text-ink">{labels.permissionPickerTitle}</span>
        {showControls ? (
          <span className="font-mono text-caption tabular-nums text-ink-faint" data-test-id={`${testId}-perm-count`}>
            {selectedCount}/{toggleableItems.length}
          </span>
        ) : null}
      </span>
      {showControls ? (
        <span className="inline-flex items-center gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={locked}
            testId={`${testId}-perm-select-all`}
            onClick={() => actions.grantAll(toggleableItems)}
          >
            {labels.selectAll}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={locked}
            testId={`${testId}-perm-select-none`}
            onClick={() => actions.revokeAll(toggleableItems)}
          >
            {labels.selectNone}
          </Button>
          <span aria-hidden className="mx-1 h-3.5 w-px bg-hairline" />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            testId={`${testId}-perm-toggle-expand`}
            onClick={onToggleAllGroups}
          >
            {anyCollapsed ? labels.expandAll : labels.collapseAll}
          </Button>
        </span>
      ) : null}
    </div>
  );
}

/** 「从已有账号复制权限」选择器。 */
function CopyGrantsFrom({
  labels,
  locked,
  copy,
  testId,
}: {
  labels: EnterpriseLocalAccountsLabels;
  locked: boolean;
  copy: CopyGrantsState;
  testId: string;
}) {
  const { ref: setSelectRef, classNames: selectClassNames } = useOwnedInputAutoComplete<GetRef<typeof Select>>();
  return (
    <div data-test-id={`${testId}-copy-grants`} className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Typography.Text type="secondary" className="whitespace-nowrap text-caption">
        {labels.copyGrantsFrom}
      </Typography.Text>
      <Select
        ref={setSelectRef}
        classNames={selectClassNames}
        allowClear
        showSearch
        size="small"
        optionFilterProp="label"
        placeholder={labels.copyGrantsFromPlaceholder}
        className="min-w-55 flex-1"
        disabled={locked}
        loading={copy.copyLoading}
        value={copy.copySourceId}
        onFocus={() => void copy.ensureCopyOptions()}
        onOpenChange={(open) => {
          if (open) void copy.ensureCopyOptions();
        }}
        onChange={(next) => {
          if (!next) {
            copy.clearCopySource();
            return;
          }
          void copy.importFrom(String(next));
        }}
        options={copy.copyOptions.map((row) => ({
          value: row.id,
          label: row.email ? `${row.username} (${row.email})` : row.username,
        }))}
        data-test-id={`${testId}-copy-grants-select`}
      />
      {copy.copyError ? (
        <Typography.Text type="danger" className="text-caption">
          {labels.copyGrantsFromFailed}
        </Typography.Text>
      ) : null}
    </div>
  );
}

/** 目录区:加载失败 / 加载中 / 空 / 分组树。 */
function PickerBody({
  props,
  groups,
  baselineSet,
  locked,
  collapsedKeys,
  onToggleCollapsed,
  actions,
}: {
  props: PermissionPickerProps;
  groups: CatalogGroupNode[];
  baselineSet: Set<string>;
  locked: boolean;
  collapsedKeys: ReadonlySet<string>;
  onToggleCollapsed: (key: string) => void;
  actions: GrantActions;
}) {
  const { labels } = props;
  const hasTree = groups.length > 0;
  if (props.catalogFailed) {
    return (
      <InlineNotice
        tone="error"
        message={labels.permissionCatalogLoadFailed}
        actionLabel={labels.retry}
        onAction={props.onRetryCatalog}
        testId={`${props.testId}-catalog-error`}
      />
    );
  }
  if (props.catalogLoading && !hasTree) return <Typography.Text type="secondary">{labels.loading}</Typography.Text>;
  if (!hasTree) return <Typography.Text type="secondary">{labels.permissionPickerEmpty}</Typography.Text>;
  return (
    // 固定高度 + 内部滚动:权限目录再长也不撑开对话框。
    <div className="h-70 overflow-y-auto overscroll-contain rounded-[calc(var(--radius-control)+1px)] border border-hairline bg-paper p-1.5">
      {groups.map((node) => (
        <CatalogGroupBlock
          key={node.key}
          node={node}
          labels={labels}
          locale={props.locale}
          baselineSet={baselineSet}
          value={props.value}
          locked={locked}
          isLocalSuperadmin={props.isLocalSuperadmin}
          collapsedKeys={collapsedKeys}
          onToggleCollapsed={onToggleCollapsed}
          onGrantAll={actions.grantAll}
          onRevokeAll={actions.revokeAll}
          onToggle={actions.toggleGrant}
          onScopeChange={actions.changeScope}
          testId={props.testId}
        />
      ))}
    </div>
  );
}

export function PermissionPicker(props: PermissionPickerProps) {
  const { labels, catalog, catalogFailed, catalogLoading, baselinePermissions, value, adminLocked, isLocalSuperadmin } =
    props;
  const baselineSet = useMemo(() => new Set(baselinePermissions), [baselinePermissions]);
  const groups = useMemo(() => buildCatalogGroupTree(catalog), [catalog]);
  const groupKeys = useMemo(() => flattenGroupKeys(groups), [groups]);
  const locked = Boolean(props.disabled || adminLocked);
  const catalogReady = Boolean(catalogFailed || !catalogLoading || groups.length > 0);
  const collapse = useCollapsedGroups(groupKeys);

  const toggleableItems = useMemo(
    () => groups.flatMap((node) => collectSubtreeItems(node)).filter((item) => isToggleable(item, baselineSet, isLocalSuperadmin)),
    [baselineSet, groups, isLocalSuperadmin],
  );
  const selectedCount = toggleableItems.filter((item) => hasGrant(value, item.code)).length;

  const actions = useGrantActions({ value, onChange: props.onChange, baselinePermissions, baselineSet, locked, isLocalSuperadmin });
  const copy = useCopyGrants({
    adapter: props.adapter,
    excludeAccountId: props.excludeAccountId,
    locked,
    catalog,
    baselinePermissions,
    isLocalSuperadmin,
    onChange: props.onChange,
  });

  const showControls = groups.length > 0 && !adminLocked;
  const showCopyFrom = Boolean(props.showCopyFrom && props.adapter && !adminLocked);

  return (
    <div
      data-test-id={`${props.testId}-permission-picker`}
      data-catalog-loaded={catalogReady ? "true" : "false"}
      className="space-y-2"
    >
      <PickerHeader
        labels={labels}
        showControls={showControls}
        locked={locked}
        selectedCount={selectedCount}
        toggleableItems={toggleableItems}
        anyCollapsed={collapse.anyCollapsed}
        actions={actions}
        onToggleAllGroups={collapse.toggleAllGroups}
        testId={props.testId}
      />

      {adminLocked ? <InlineNotice tone="info" message={labels.permissionPickerAdminNote} /> : null}

      {showCopyFrom ? <CopyGrantsFrom labels={labels} locked={locked} copy={copy} testId={props.testId} /> : null}

      <PickerBody
        props={props}
        groups={groups}
        baselineSet={baselineSet}
        locked={locked}
        collapsedKeys={collapse.collapsedKeys}
        onToggleCollapsed={collapse.toggleGroupCollapsed}
        actions={actions}
      />
    </div>
  );
}

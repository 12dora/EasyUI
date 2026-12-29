"use client";

import { Checkbox, Select } from "antd";
import { Icon } from "../icons/icon";
import { CollapseReveal } from "../primitives/collapse-reveal";
import {
  defaultScopeForCode,
  grantScope,
  hasGrant,
  isGrantable,
  isHighRisk,
  permissionDisplayName,
  type CatalogGroupNode,
} from "./grants";
import { collectSubtreeItems, isToggleable, shouldShowGroupBaselineHint } from "./permission-picker-helpers";
import type {
  EnterpriseLocalAccountsLabels,
  LocalAccountsPermissionCatalogItem,
  LocalGrant,
} from "./types";

type ItemHandler = (item: LocalAccountsPermissionCatalogItem, checked: boolean) => void;
type ScopeHandler = (item: LocalAccountsPermissionCatalogItem, scope: string) => void;
type ItemsHandler = (items: readonly LocalAccountsPermissionCatalogItem[]) => void;

export type CatalogGroupBlockProps = {
  node: CatalogGroupNode;
  labels: EnterpriseLocalAccountsLabels;
  locale: string;
  baselineSet: Set<string>;
  value: LocalGrant[];
  locked: boolean;
  isLocalSuperadmin: boolean;
  collapsedKeys: ReadonlySet<string>;
  onToggleCollapsed: (key: string) => void;
  onGrantAll: ItemsHandler;
  onRevokeAll: ItemsHandler;
  onToggle: ItemHandler;
  onScopeChange: ScopeHandler;
  /** 页面 testId:组 `${testId}-perm-group-<key>`,行 `${testId}-perm-<code>` 等。 */
  testId: string;
  /** 祖先组头已经标过「默认拥有」时,嵌套组不再重复。 */
  baselineHintOnAncestor?: boolean;
};

/** 组头:折叠按钮 + 组全选勾选框 + 基线短注 + 已选计数。 */
function GroupHeader({
  node,
  labels,
  open,
  groupLabel,
  locked,
  subtreeToggleable,
  subtreeSelected,
  baselineHint,
  onToggleCollapsed,
  onGrantAll,
  onRevokeAll,
  testId,
}: {
  node: CatalogGroupNode;
  labels: EnterpriseLocalAccountsLabels;
  open: boolean;
  groupLabel: string;
  locked: boolean;
  subtreeToggleable: LocalAccountsPermissionCatalogItem[];
  subtreeSelected: number;
  baselineHint?: string;
  onToggleCollapsed: (key: string) => void;
  onGrantAll: ItemsHandler;
  onRevokeAll: ItemsHandler;
  testId: string;
}) {
  const allSelected = subtreeToggleable.length > 0 && subtreeSelected === subtreeToggleable.length;
  return (
    <div className="flex items-center gap-1 rounded-[var(--radius-control)] px-1 py-1 transition-colors hover:bg-paper-deep">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${open ? labels.collapseAll : labels.expandAll}: ${groupLabel}`}
        data-test-id={`${testId}-perm-group-toggle-${node.key}`}
        onClick={() => onToggleCollapsed(node.key)}
        className="flex size-5 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-faint transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out-paper)] hover:bg-ink/[0.06] hover:text-ink"
      >
        <Icon
          glyph="chevronRight"
          size={14}
          className={`size-3 transition-transform duration-[var(--duration-fast)] ease-[var(--ease-out-paper)] ${open ? "rotate-90" : ""}`}
        />
      </button>
      <Checkbox
        checked={allSelected}
        indeterminate={subtreeSelected > 0 && !allSelected}
        disabled={locked || subtreeToggleable.length === 0}
        onChange={(event) =>
          event.target.checked ? onGrantAll(subtreeToggleable) : onRevokeAll(subtreeToggleable)
        }
        data-test-id={`${testId}-perm-group-select-${node.key}`}
      >
        <span className="text-body font-medium text-ink">{groupLabel}</span>
      </Checkbox>
      {baselineHint ? (
        <span className="text-caption text-ink-faint" data-test-id={`${testId}-perm-group-baseline-${node.key}`}>
          {baselineHint}
        </span>
      ) : null}
      {subtreeToggleable.length > 0 ? (
        <span className="ml-auto pr-1 font-mono text-caption tabular-nums text-ink-faint">
          {subtreeSelected}/{subtreeToggleable.length}
        </span>
      ) : null}
    </div>
  );
}

export function CatalogGroupBlock(props: CatalogGroupBlockProps) {
  const { node, labels, locale, baselineSet, value, locked, isLocalSuperadmin, collapsedKeys, testId } = props;
  const hasContent = node.items.length > 0 || node.children.length > 0;
  if (!hasContent) return null;

  const open = !collapsedKeys.has(node.key);
  const subtreeItems = collectSubtreeItems(node);
  const subtreeToggleable = subtreeItems.filter((item) =>
    isToggleable(item, baselineSet, isLocalSuperadmin),
  );
  const subtreeSelected = subtreeToggleable.filter((item) => hasGrant(value, item.code)).length;
  const groupLabel = labels.permissionGroupLabels?.[node.key] ?? node.label;
  const showBaselineHint = shouldShowGroupBaselineHint(
    subtreeItems,
    baselineSet,
    Boolean(props.baselineHintOnAncestor),
  );

  return (
    <div data-test-id={`${testId}-perm-group-${node.key}`}>
      <GroupHeader
        node={node}
        labels={labels}
        open={open}
        groupLabel={groupLabel}
        locked={locked}
        subtreeToggleable={subtreeToggleable}
        subtreeSelected={subtreeSelected}
        baselineHint={showBaselineHint ? labels.permissionPickerBaselineHint : undefined}
        onToggleCollapsed={props.onToggleCollapsed}
        onGrantAll={props.onGrantAll}
        onRevokeAll={props.onRevokeAll}
        testId={testId}
      />
      <CollapseReveal open={open}>
        <div className="mb-1 ml-2.25 border-l border-hairline-soft pl-4">
          {node.items.map((item) => (
            <PermissionRow
              key={item.code}
              item={item}
              labels={labels}
              locale={locale}
              isBaseline={baselineSet.has(item.code)}
              checked={hasGrant(value, item.code)}
              scope={grantScope(value, item.code)}
              locked={locked}
              isLocalSuperadmin={isLocalSuperadmin}
              onToggle={props.onToggle}
              onScopeChange={props.onScopeChange}
              testId={testId}
            />
          ))}
          {node.children.map((child) => (
            <CatalogGroupBlock
              key={child.key}
              {...props}
              node={child}
              baselineHintOnAncestor={showBaselineHint || props.baselineHintOnAncestor}
            />
          ))}
        </div>
      </CollapseReveal>
    </div>
  );
}

/** 行内次要提示:不可授予。基线说明改在组头,不在每行重复。 */
function PermissionRowNote({
  item,
  labels,
  grantable,
  testId,
}: {
  item: LocalAccountsPermissionCatalogItem;
  labels: EnterpriseLocalAccountsLabels;
  grantable: boolean;
  testId: string;
}) {
  if (grantable) return null;
  return (
    <span
      className="text-caption text-ink-faint"
      data-test-id={`${testId}-perm-not-grantable-${item.code}`}
    >
      {labels.permissionNotGrantable}
    </span>
  );
}

/** 勾选框内的名称 + 高危标记。权限代码只放 title,不进正文。 */
function PermissionRowLabel({
  item,
  labels,
  name,
  high,
  testId,
}: {
  item: LocalAccountsPermissionCatalogItem;
  labels: EnterpriseLocalAccountsLabels;
  name: string;
  high: boolean;
  testId: string;
}) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
      <span className="text-body text-ink" title={name === item.code ? undefined : item.code}>
        {name}
      </span>
      {high ? (
        // 高风险是带颜色的文字,与授权目录的「风险」列同一做法(标签会和状态抢眼);琥珀文字色 --status-pending-ink 过 AA。
        <span className="text-caption text-[rgb(var(--status-pending-ink))]" data-test-id={`${testId}-perm-high-${item.code}`}>
          {labels.permissionHighRisk}
        </span>
      ) : null}
    </span>
  );
}

/** 作用域下拉:当前作用域不合法时显示默认作用域。 */
function PermissionScopeSelect({
  item,
  labels,
  scope,
  scopes,
  disabled,
  onScopeChange,
  testId,
}: {
  item: LocalAccountsPermissionCatalogItem;
  labels: EnterpriseLocalAccountsLabels;
  scope?: string;
  scopes: readonly string[];
  disabled: boolean;
  onScopeChange: ScopeHandler;
  testId: string;
}) {
  const shown = scope && scopes.includes(scope) ? scope : defaultScopeForCode(item) ?? scopes[0];
  return (
    <span className="ml-auto inline-flex items-center gap-1.5">
      <span className="text-caption text-ink-faint">{labels.scopeLabel}</span>
      <Select
        size="small"
        value={shown}
        disabled={disabled}
        style={{ minWidth: 96 }}
        options={scopes.map((entry) => ({ value: entry, label: entry }))}
        onChange={(next) => onScopeChange(item, String(next))}
        data-test-id={`${testId}-perm-scope-${item.code}`}
      />
    </span>
  );
}

/** 行状态:是否禁用、是否显示作用域下拉、测试 id。 */
function rowStateOf(
  item: LocalAccountsPermissionCatalogItem,
  flags: { isBaseline: boolean; checked: boolean; locked: boolean; isLocalSuperadmin: boolean; testId: string },
) {
  const grantable = isGrantable(item);
  const high = isHighRisk(item);
  const highBlocked = high && !flags.isLocalSuperadmin;
  const itemDisabled = flags.locked || flags.isBaseline || !grantable || highBlocked;
  const scopes = item.grantableScopes ?? [];
  const showScopeSelect = flags.checked && !flags.isBaseline && grantable && scopes.length > 1;
  const rowId = flags.isBaseline
    ? `${flags.testId}-perm-baseline-${item.code}`
    : `${flags.testId}-perm-${item.code}`;
  return { grantable, high, itemDisabled, scopes, showScopeSelect, rowId };
}

function PermissionRow({
  item,
  labels,
  locale,
  isBaseline,
  checked,
  scope,
  locked,
  isLocalSuperadmin,
  onToggle,
  onScopeChange,
  testId,
}: {
  item: LocalAccountsPermissionCatalogItem;
  labels: EnterpriseLocalAccountsLabels;
  locale: string;
  isBaseline: boolean;
  checked: boolean;
  scope?: string;
  locked: boolean;
  isLocalSuperadmin: boolean;
  onToggle: ItemHandler;
  onScopeChange: ScopeHandler;
  testId: string;
}) {
  const { grantable, high, itemDisabled, scopes, showScopeSelect, rowId } = rowStateOf(item, {
    isBaseline,
    checked,
    locked,
    isLocalSuperadmin,
    testId,
  });

  return (
    <div
      data-test-id={rowId}
      className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-[var(--radius-control)] px-1 py-0.75 transition-colors hover:bg-paper-deep"
    >
      <Checkbox
        checked={isBaseline || checked}
        disabled={itemDisabled}
        onChange={(event) => onToggle(item, event.target.checked)}
        data-test-id={`${rowId}-checkbox`}
      >
        <PermissionRowLabel item={item} labels={labels} name={permissionDisplayName(item, locale)} high={high} testId={testId} />
      </Checkbox>
      <PermissionRowNote item={item} labels={labels} grantable={grantable} testId={testId} />
      {showScopeSelect ? (
        <PermissionScopeSelect
          item={item}
          labels={labels}
          scope={scope}
          scopes={scopes}
          disabled={itemDisabled}
          onScopeChange={onScopeChange}
          testId={testId}
        />
      ) : null}
    </div>
  );
}

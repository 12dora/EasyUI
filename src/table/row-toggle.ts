"use client";

/**
 * 整行点击切换展开(`expandable.toggleOnRowClick`)—— DataTable / ClientTable / DataTableShell / DensityTable / TableCards 共用。
 *
 * 缺省规则(`shouldToggleOnRowClick`):未显式给 `toggleOnRowClick` 且该行没有别的行动作(没有 `rowHref` /
 * `onRowActivate` / 宿主 `onRow.onClick`)时,点可展开的行即切换展开
 * (含未传 `expandable` 的纯 `children` 树);显式 `true` / `false` / 谓词始终优先。不可展开的行不带手形指针。
 *
 * 开关不在这里重算展开状态:行被点中后,去本行(或卡片)里找属于自己的展开按钮替它点一下 —— EasyUI 的
 * (`data-part="expand-toggle"`)或 antd 自带的(`DensityTable` / `DataTableShell` / 纯 `children` 树)。
 * 受控 / 非受控、树形行、明细行都走按钮自己的那条路径,读屏与回调不会分叉。
 * 行里不会有这样的按钮时(`showExpandColumn: false`、宿主自定义 `expandIcon`)整表(含手机卡片)不开整行点击,也不带手形指针。
 *
 * 什么算「点在行上」沿用整行激活(`isPlainRowClick`):行内链接 / 按钮 / 输入框 / `data-row-click="ignore"`
 * 等控件、嵌套表格、弹出层冒上来的点击、拖选文字后的那一下都不切换;宿主 `onRow.onClick` 先跑,`preventDefault()` 即拦下。
 */

import type { TableProps } from "antd";
import type { ExpandableConfig } from "antd/es/table/interface";
import type { MouseEvent } from "react";

import { isEasyExpandIcon } from "./data-table-expand";
import { belongsToRow, isPlainRowClick, mergeRowProps, type RowElementProps } from "./row-activation";

/** `true` = 所有可展开的行;`false` = 关闭;函数 = 只对返回真的行(行不可展开时本来就不切换)。 */
export type ToggleOnRowClick<T> = boolean | ((row: T) => boolean);

/** antd 自带箭头:叶子行 / 不可展开的行是 `-spaced` 占位,不算。 */
const TOGGLE_SELECTOR = '[data-part="expand-toggle"], button.ant-table-row-expand-icon:not(.ant-table-row-expand-icon-spaced)';
const ROW_TOGGLE_CLASS = "cursor-pointer";

export interface RowToggleConfig<T> {
  option: ToggleOnRowClick<T> | undefined;
  showExpandColumn?: boolean;
  expandIcon?: ExpandableConfig<T>["expandIcon"];
  rowExpandable?: ExpandableConfig<T>["rowExpandable"];
  hasExpandedRowRender?: boolean;
  childrenColumnName?: string;
  hasRowActivation?: boolean;
}

/** 这一行有没有可展开的内容:`rowExpandable` 说了算;明细行表都可展开;树形行看 `children`(含未传 `expandable` 的纯 `children` 树;空数组 = 懒加载,也算)。 */
export function rowCanExpandFrom<T>(
  config: Pick<RowToggleConfig<T>, "rowExpandable" | "hasExpandedRowRender" | "childrenColumnName">,
  record: T,
): boolean {
  if (config.rowExpandable) return config.rowExpandable(record);
  if (config.hasExpandedRowRender) return true;
  if (record === null || typeof record !== "object") return false;
  return Array.isArray((record as Record<string, unknown>)[config.childrenColumnName ?? "children"]);
}

export function rowCanExpand<T>(expandable: ExpandableConfig<T> | undefined, record: T): boolean {
  return rowCanExpandFrom(
    {
      rowExpandable: expandable?.rowExpandable,
      hasExpandedRowRender: Boolean(expandable?.expandedRowRender),
      childrenColumnName: expandable?.childrenColumnName,
    },
    record,
  );
}

/** 行里会有可替它点的展开按钮:展开列没关且箭头是 EasyUI 或 antd 自带的。 */
export function hasRowToggleButtonFrom<T>(config: Pick<RowToggleConfig<T>, "showExpandColumn" | "expandIcon">): boolean {
  if (config.showExpandColumn === false) return false;
  return config.expandIcon === undefined || isEasyExpandIcon(config.expandIcon);
}

export function hasRowToggleButton<T>(expandable: ExpandableConfig<T> | undefined): boolean {
  return !expandable || hasRowToggleButtonFrom(expandable);
}

/** 找属于本行的展开按钮(跳过单元格 / 卡片里嵌套表格自己的展开按钮)。 */
function ownToggleButton(row: HTMLElement): HTMLElement | null {
  for (const button of row.querySelectorAll<HTMLElement>(TOGGLE_SELECTOR)) {
    if (belongsToRow(row, button)) return button;
  }
  return null;
}

/** 点击行时替它点展开按钮。 */
function toggleFromRow(event: MouseEvent<HTMLElement>): void {
  if (!isPlainRowClick(event)) return;
  ownToggleButton(event.currentTarget)?.click();
}

const ROW_TOGGLE_PROPS: RowElementProps = { className: ROW_TOGGLE_CLASS, onClick: toggleFromRow };

export interface RowToggleDecisionInput<T> {
  config: RowToggleConfig<T>;
  row: T;
  /** 当前行是否有宿主自定义的 `onRow.onClick`。 */
  hasCustomRowClick?: boolean;
}

/** 整张表有没有可能点行切换:行里有可点的箭头,且没有显式关掉、也没有被表格级行激活占用。 */
function tableMayToggle<T>(config: RowToggleConfig<T>): boolean {
  if (!hasRowToggleButtonFrom(config)) return false;
  return config.option === undefined ? !config.hasRowActivation : config.option !== false;
}

/**
 * 这一行要不要「点行切换展开」的唯一判定(DataTable / ClientTable / DataTableShell / DensityTable / TableCards 共用):
 * - 行里没有可点的展开按钮(`showExpandColumn: false` 或宿主自定义 `expandIcon`)→ false;
 * - 行本身不可展开 → false(不带手形指针);
 * - 显式给了 `toggleOnRowClick`(`true` / `false` / 谓词)→ 以显式值为准;
 * - 未给时:没有别的行动作(`rowHref` / `onRowActivate` / 宿主 `onRow.onClick`)→ true,否则 false。
 */
export function shouldToggleOnRowClick<T>({ config, row, hasCustomRowClick = false }: RowToggleDecisionInput<T>): boolean {
  if (!tableMayToggle(config) || !rowCanExpandFrom(config, row)) return false;
  if (config.option !== undefined) return typeof config.option === "function" ? config.option(row) : config.option;
  return !hasCustomRowClick;
}

/** 把共享策略落到单行属性上:按 `shouldToggleOnRowClick` 叠上手形指针与点击。 */
export function applyRowToggle<T>(
  hostProps: RowElementProps | undefined,
  row: T,
  config: RowToggleConfig<T>,
): RowElementProps | undefined {
  if (!shouldToggleOnRowClick({ config, row, hasCustomRowClick: Boolean(hostProps?.onClick) })) return hostProps;
  return mergeRowProps(hostProps, ROW_TOGGLE_PROPS);
}

function rowToggleConfigOf<T>(
  option: ToggleOnRowClick<T> | undefined,
  expandable: ExpandableConfig<T> | undefined,
  hasRowActivation: boolean,
): RowToggleConfig<T> {
  return {
    option,
    showExpandColumn: expandable?.showExpandColumn,
    expandIcon: expandable?.expandIcon,
    rowExpandable: expandable?.rowExpandable,
    hasExpandedRowRender: Boolean(expandable?.expandedRowRender),
    childrenColumnName: expandable?.childrenColumnName,
    hasRowActivation,
  };
}

/** 包一层 antd `onRow`:宿主的 `onRow` 照旧生效(先跑),再按 `shouldToggleOnRowClick` 决定是否叠上整行点击切换。 */
export function withRowToggle<T>(
  onRow: TableProps<T>["onRow"],
  option: ToggleOnRowClick<T> | undefined,
  expandable: ExpandableConfig<T> | undefined,
  hasRowActivation = false,
): TableProps<T>["onRow"] {
  const config = rowToggleConfigOf(option, expandable, hasRowActivation);
  if (!onRow && !tableMayToggle(config)) return undefined;
  return (record, index) => applyRowToggle(onRow?.(record, index), record, config) ?? {};
}

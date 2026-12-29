"use client";

/**
 * 树形表的接线 —— `DataTable` / `ClientTable` / `DataTableShell` 共用一处,判定只有一条
 * `hasNestedRows`(每次渲染只扫一遍行):
 *   - 当前数据有父行:EasyUI 箭头(默认补上的,或 `markEasyExpandIcon` 标过的)照常进树形模式,
 *     箭头所在列的内容包成悬挂缩进,叶子行留占位对齐;
 *   - 一行父行都没有:拿掉 EasyUI 箭头,表格不进树形模式,首列齐左、不留空槽。
 * 宿主自己给的 `expandIcon`、`expandedRowRender` 原样不动。
 *
 * `columns` 不给(宿主用 `<Table.Column>` JSX 子元素写列)时不包内容:箭头照常、平铺数据照样齐左,
 * 只是长名字折行会钻到箭头下面 —— 要悬挂缩进就改用 `columns` 数组,或在首列 render 里自己套
 * `ExpandCellContent`。
 */

import { Grid } from "antd";
import type { ColumnsType } from "antd/es/table";
import type { ExpandableConfig } from "antd/es/table/interface";
import { useMemo } from "react";

import {
  hasNestedRows,
  withDefaultExpandIcon,
  withExpandToggleTestId,
  withoutIdleExpandIcon,
  type ExpandLabels,
  type ExpandToggleLabel,
  type ExpandToggleTestId,
} from "./data-table-expand";
import { withExpandCellContent, type ExpandScreens } from "./data-table-expand-cell";

const useBreakpoint = Grid.useBreakpoint as (refreshOnChange?: boolean) => ExpandScreens;

export interface ExpandTreeOptions<T> {
  /** 宿主列;`undefined` = JSX 子元素写列,不包内容。 */
  columns: ColumnsType<T> | undefined;
  expandable: ExpandableConfig<T> | undefined;
  /** 当前交给表格的行(只看顶层)。 */
  rows: readonly T[] | undefined;
  /** 表格有勾选列。 */
  selection: boolean;
  /**
   * 宿主没给 `expandIcon` 时要不要补 EasyUI 箭头(`DataTable` / `ClientTable` 默认补;
   * `DataTableShell` 历来用 antd 自带箭头,不补,只处理 EasyUI 箭头)。
   */
  defaultIcon: boolean;
  labels?: ExpandLabels;
  /** 默认箭头按行的读屏名字(只作用于这里补上的 EasyUI 箭头)。 */
  toggleLabel?: ExpandToggleLabel<T>;
  /** EasyUI 箭头按行的 `data-test-id`。 */
  toggleTestId?: ExpandToggleTestId<T>;
  /** 已经算好的「有没有父行」(`useExpandLayout` 的 column 版式会让它一旦为真就保持);不给就按 `rows` 现算。 */
  nested?: boolean;
}

export interface ExpandTree<T> {
  expandable: ExpandableConfig<T> | undefined;
  columns: ColumnsType<T> | undefined;
}

export function useExpandTree<T>(options: ExpandTreeOptions<T>): ExpandTree<T> {
  const { columns, expandable, rows, selection, defaultIcon, labels, toggleLabel, toggleTestId, nested: known } = options;
  const childrenColumnName = expandable?.childrenColumnName;
  const nested = useMemo(() => known ?? hasNestedRows(rows ?? [], childrenColumnName), [known, rows, childrenColumnName]);
  // 断点只用来跳过 `responsive` 不匹配的列(与 antd 取列一致)。没有响应式列时不随断点重渲染 ——
  // 与 antd Table 内部同一个开关(公开类型没写这个参数,运行时就是 `useBreakpoint(refreshOnChange)`)。
  const responsive = Boolean(columns?.some((column) => "responsive" in column && column.responsive));
  const screens = useBreakpoint(responsive);
  const iconLabels = toggleLabel ? { ...labels, toggleLabel } : labels;
  const iconTree = defaultIcon ? withDefaultExpandIcon(expandable, iconLabels, nested) : withoutIdleExpandIcon(expandable, nested);
  // 按行 testId 包在最终的 EasyUI 箭头外面:展开列版式、明细行数据格都调用这同一个箭头,testId 一路带到 `TableExpandIcon`。
  const tree = withExpandToggleTestId(iconTree, toggleTestId);
  // 不做 useMemo:`expandable` / `rowSelection` 在宿主侧通常每次渲染都是新对象,缓存命中不了;
  // 包装只换 render,列的 key / dataIndex 不变,antd 的筛选 / 排序状态不受影响。
  const wrapped = columns ? withExpandCellContent(columns, { expandable: tree, nested, selection, screens }) : columns;
  return { expandable: tree, columns: wrapped };
}

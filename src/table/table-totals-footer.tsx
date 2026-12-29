"use client";

/**
 * 桌面合计行:antd `summary` 的 `Table.Summary`(`fixed="bottom"`),有合计的列显示格式化后的合计,
 * 第一个没有合计的数据列写行名。分页时两行「本页合计」「全部合计」,一页放得下时一行「合计」(`totalsRows`)。
 *
 * 合计行的格子按位置对列,所以首列前面多出来的工具列都要占位:勾选列(antd 自己加)、EasyUI 展开箭头列
 * (`EXPAND_COLUMN_KEY`)、行拖柄列(`SORT_COLUMN_KEY`),这两列已经在传给 antd 的 `columns` 里;宿主自定义
 * `expandIcon` 的明细行表,antd 另加一条展开列(`showExpandColumn !== false`),同样占位。
 * 宿主自己给了 `summary` 就用宿主的,不重复画。
 */

import { Grid, Table } from "antd";
import type { ColumnType, ColumnsType, TableProps } from "antd/es/table";
import type { ExpandableConfig } from "antd/es/table/interface";
import type { ReactNode } from "react";

import type { ExpandScreens } from "./data-table-expand-cell";
import { EXPAND_COLUMN_KEY } from "./data-table-expand-column";
import { DEFAULT_ACTIONS_KEY, isActionsColumn } from "./table-cards-columns";
import type { MobileColumn } from "./table-columns";
import { dividerClassesOf } from "./table-antd-layout";
import type { TableTotalLabels } from "./table-labels";
import type { TableTotal, TableTotals } from "./table-query";
import { SORT_COLUMN_KEY } from "./table-sortable";
import { TotalFigures, columnTotalsOf, totalsRows, visibleLeaves, type TotalsRow } from "./table-totals";

export interface TableSummaryArgs<T> {
  /** 宿主自己的 `summary`;给了就原样用它。 */
  host: TableProps<T>["summary"];
  /** 传给 antd 的最终列(含展开箭头列 / 拖柄列)。 */
  columns: ColumnsType<T> | undefined;
  totals: TableTotals | undefined;
  /**
   * 本页合计:服务端 `Page.pageTotals`,或按当前页的行算(`ClientTable` 本地分页,收 antd 交给 `summary` 的本页行)。
   * 与 `total` 一起决定画一行还是两行(`totalsRows`)。
   */
  pageTotals?: TableTotals | ((pageRows: readonly T[]) => TableTotals | undefined);
  /** 行名:「合计」/「本页合计」/「全部合计」。 */
  labels: TableTotalLabels;
  /** 表格带勾选列(antd 在 `columns` 之外另加)。 */
  selection: boolean;
  expandable: ExpandableConfig<T> | undefined;
  testId: string;
  /** 当前页的数据行;为空时不画自动合计行。 */
  rows?: readonly T[];
  /**
   * 全部行数(服务端 `Page.total` / `ClientTable` 筛选后的行数):为 0 时即使 `totals` 有残留键值也不画自动合计行;
   * 多于本页行数且有本页合计时画两行。
   */
  total?: number;
  /** 当前断点表:antd 丢掉的顶层响应式列在合计行里也不出格子。 */
  screens?: ExpandScreens;
}

/** 工具列的占位格:沿用表头 / 数据行同一套边距规则(`table.css` 按这些类认出 8px 的窄工具列)。 */
const SELECTION_CLASS = "ant-table-selection-column";
const EXPAND_CLASS = "eui-expand-column";

interface FooterCell {
  key: string;
  className?: string;
  align?: ColumnType<unknown>["align"];
  content: ReactNode;
}

const useBreakpoint = Grid.useBreakpoint as (refreshOnChange?: boolean) => ExpandScreens;

function hasNoRows<T>(args: Omit<TableSummaryArgs<T>, "screens">): boolean {
  if (args.total !== undefined && args.total <= 0) return true;
  return args.rows !== undefined && args.rows.length === 0;
}

/**
 * 桌面表格的 `summary`:宿主的优先;否则有数据行且有合计就自动画合计行;空表或无合计 → `undefined`。
 * 带 `responsive` 的列时订阅断点(antd 同样在断点外丢列),合计行的格子才对得上。
 */
export function useTableSummary<T>(args: Omit<TableSummaryArgs<T>, "screens">): TableProps<T>["summary"] {
  const responsive = args.columns?.some((column) => Boolean((column as { responsive?: unknown }).responsive)) ?? false;
  const screens = useBreakpoint(responsive);
  if (args.host) return args.host;
  if (hasNoRows(args) || columnTotalsOf(args.columns, args.totals, screens).size === 0) return undefined;
  return (pageRows) => (pageRows.length === 0 ? null : totalsFooter({ ...args, screens }, pageRows));
}

function rowsOf<T>(args: TableSummaryArgs<T>, pageRows: readonly T[]): TotalsRow[] {
  const pageTotals = typeof args.pageTotals === "function" ? args.pageTotals(pageRows) : args.pageTotals;
  return totalsRows({ totals: args.totals, pageTotals, count: args.total, shown: pageRows.length, labels: args.labels });
}

/** 必须直接返回 `<Table.Summary>` 元素(不能再包一层组件):rc-table 认它的 `fixed` 才会把合计行吸底。 */
function totalsFooter<T>(args: TableSummaryArgs<T>, pageRows: readonly T[]): ReactNode {
  return (
    <Table.Summary fixed="bottom">
      {rowsOf(args, pageRows).map((row) => (
        <Table.Summary.Row key={row.kind} data-part="total-row" data-total={row.kind}>
          {footerCells(args, row).map((cell, index) => (
            <Table.Summary.Cell key={cell.key} index={index} className={cell.className} align={cell.align}>
              {cell.content}
            </Table.Summary.Cell>
          ))}
        </Table.Summary.Row>
      ))}
    </Table.Summary>
  );
}

/** 勾选列、antd 另加的展开列在 `columns` 之外,排在最前。 */
function leadingCells<T>({ selection, expandable }: TableSummaryArgs<T>): FooterCell[] {
  const cells: FooterCell[] = [];
  if (selection) cells.push({ key: "__selection__", className: SELECTION_CLASS, content: null });
  if (expandable?.expandedRowRender && expandable.showExpandColumn !== false) {
    cells.push({ key: "__antd_expand__", className: "ant-table-row-expand-icon-cell", content: null });
  }
  return cells;
}

/** 一行合计的格子;本页那一行的 test id 多一段 `page-`(`<testId>-page-total-<列>`),全部 / 唯一一行沿用 `<testId>-total-<列>`。 */
function footerCells<T>(args: TableSummaryArgs<T>, row: TotalsRow): FooterCell[] {
  const found = columnTotalsOf(args.columns, row.totals, args.screens);
  const prefix = row.kind === "page" ? `${args.testId}-page` : args.testId;
  const leaves = visibleLeaves(args.columns ?? [], args.screens);
  // 行名的格子按全部合计定:两行的行名落在同一列。
  const summed = columnTotalsOf(args.columns, args.totals, args.screens);
  const labelled = leaves.find((column) => !isToolColumn(column) && !summed.has(column));
  const cells = leaves.map((column, index): FooterCell => {
    const key = String(column.key ?? index);
    const tool = toolCellOf(column);
    if (tool) return { key, className: tool, content: null };
    const total = found.get(column);
    const testId = `${prefix}-total-${key}`;
    // 列的纵向分割线(`divider`)在合计行里同一条。
    const className = dividerClassesOf(column);
    if (total !== undefined) return { key, className, align: column.align, content: <TotalCell testId={testId} column={column} total={total} /> };
    const content = column === labelled ? <span data-part="total-label" data-test-id={`${prefix}-total-label`}>{row.label}</span> : null;
    return { key, className, align: column.align, content };
  });
  return [...leadingCells(args), ...cells];
}

/** 展开箭头列 / 拖柄列在合计行里是占位格,返回它沿用的类;其余列返回 `undefined`。 */
function toolCellOf<T>(column: MobileColumn<T>): string | undefined {
  if (column.key === EXPAND_COLUMN_KEY) return EXPAND_CLASS;
  return column.key === SORT_COLUMN_KEY ? SELECTION_CLASS : undefined;
}

function TotalCell<T>({ testId, column, total }: { testId: string; column: MobileColumn<T>; total: TableTotal }) {
  return (
    <span data-part="table-total" data-test-id={testId} className="whitespace-nowrap tabular-nums">
      <TotalFigures column={column} total={total} />
    </span>
  );
}

/** 展开箭头列 / 拖柄列 / 操作列不是数据列:不放「合计」二字。 */
function isToolColumn<T>(column: MobileColumn<T>): boolean {
  return toolCellOf(column) !== undefined || isActionsColumn(column, DEFAULT_ACTIONS_KEY);
}

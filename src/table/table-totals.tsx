"use client";

/**
 * 表格合计的共用部分:合计从哪来、对应哪一列、一格怎么画。
 *
 * 合计只有一种形态 `TableTotals`(键 = 列的 `key` / `dataIndex`,值 = 十进制字符串,或多币种的
 * `{ 币种: 十进制字符串 }`):`DataTable` 读服务端 `Page.totals`,`ClientTable` 对已加载的行求和得到同一形态,
 * 桌面合计行(`table-totals-footer`)与手机合计卡片(`table-cards-totals`)都只认它。
 * 格式化沿用列自己的 `formatTotal`(金额 / 数量 / 数值预设写上,与单元格同一口径);多币种逐币种显示,从不相加。
 *
 * 分页时合计分两行(`totalsRows`,桌面合计行与手机合计卡共用这一条规则):「本页合计」(服务端 `Page.pageTotals`,
 * 或 `ClientTable` 对当前页的行求和)在上,「全部合计」在下;一页放得下(或没有本页合计)时只一行「合计」。
 */

import type { ColumnsType } from "antd/es/table";
import { Fragment, type ReactNode } from "react";

import { formatNumber } from "../format";
import { hiddenByScreen, type ExpandScreens } from "./data-table-expand-cell";
import { filterRows, readCell, shownColumns } from "./table-cards-columns";
import type { MobileColumn } from "./table-columns";
import { sumDecimals } from "./table-decimal";
import type { TableTotalLabels } from "./table-labels";
import type { TableTotal, TableTotals } from "./table-query";

/** 多币种合计里各币种之间的分隔。 */
const FIGURE_SEPARATOR = " · ";

/** 列的 `dataIndex`(路径写法拼成 `a.b`)。 */
function dataIndexKey<T>(column: MobileColumn<T>): string | undefined {
  const index = column.dataIndex;
  if (index === undefined || index === null) return undefined;
  return Array.isArray(index) ? index.join(".") : String(index);
}

/** 合计里这一列的键:`key` 优先,没有取 `dataIndex`。 */
function totalKeyOf<T>(column: MobileColumn<T>): string | undefined {
  return column.key === undefined ? dataIndexKey(column) : String(column.key);
}

/** 这一列在合计里的值:`key` 或 `dataIndex` 任一命中即可;`aggregate: "none"` 的列从不出合计。 */
function totalOf<T>(column: MobileColumn<T>, totals: TableTotals): TableTotal | undefined {
  if (column.aggregate === "none") return undefined;
  const keys = [column.key === undefined ? undefined : String(column.key), dataIndexKey(column)];
  const hit = keys.find((key) => key !== undefined && Object.prototype.hasOwnProperty.call(totals, key));
  return hit === undefined ? undefined : totals[hit];
}

/**
 * 当前可见的叶子列:列设置 / `hidden` 隐藏的不算;给了断点表(桌面表格)时,断点外的顶层响应式列也不算
 * (antd 在交给 rc-table 之前就丢掉了它们,合计行的格子按位置对列,多一格就整行错位)。
 */
export function visibleLeaves<T>(columns: ColumnsType<T>, screens?: ExpandScreens): readonly MobileColumn<T>[] {
  return shownColumns(columns.filter((column) => !hiddenByScreen(column, screens, true)));
}

/** 当前可见的列里哪些有合计(按列顺序)。`screens` 见 `visibleLeaves`。 */
export function columnTotalsOf<T>(
  columns: ColumnsType<T> | undefined,
  totals: TableTotals | undefined,
  screens?: ExpandScreens,
): ReadonlyMap<MobileColumn<T>, TableTotal> {
  const found = new Map<MobileColumn<T>, TableTotal>();
  if (!totals || !columns) return found;
  for (const column of visibleLeaves(columns, screens)) {
    const total = totalOf(column, totals);
    if (total !== undefined) found.set(column, total);
  }
  return found;
}

/** 一列的合计 → 节点:单值一个数字,多币种逐币种 `¥1,234.00 · US$56.00`。 */
export function TotalFigures<T>({ column, total }: { column: MobileColumn<T>; total: TableTotal }): ReactNode {
  const entries: [string, string][] = typeof total === "string" ? [["", total]] : Object.entries(total);
  return entries.map(([code, amount], index) => (
    <Fragment key={code}>
      {index > 0 ? <span className="text-ink-faint">{FIGURE_SEPARATOR}</span> : null}
      <span data-part="total-figure" data-currency={code || undefined}>
        {figureOf(column, amount, code || undefined)}
      </span>
    </Fragment>
  ));
}

/** 手写列没有 `formatTotal` 时按千分位数字显示(币种前缀)。 */
function figureOf<T>(column: MobileColumn<T>, amount: string, currency: string | undefined): ReactNode {
  if (column.formatTotal) return column.formatTotal(amount, currency);
  const text = formatNumber(amount);
  return currency ? `${currency} ${text}` : text;
}

/** 一列对已加载的行求和;给了 `aggregateCurrency` 就按币种分开(每个币种一个数组,逐行追加,O(n))。 */
function columnSum<T extends object>(column: MobileColumn<T>, rows: readonly T[]): TableTotal {
  const valueOf = (row: T): unknown => (column.aggregateValue ? column.aggregateValue(row) : readCell(row, column.dataIndex));
  const currencyOf = column.aggregateCurrency;
  if (!currencyOf) return sumDecimals(rows.map(valueOf));
  const groups = new Map<string, unknown[]>();
  for (const row of rows) {
    const code = currencyOf(row) ?? "";
    const group = groups.get(code);
    if (group) group.push(valueOf(row));
    else groups.set(code, [valueOf(row)]);
  }
  return Object.fromEntries([...groups].map(([code, values]) => [code, sumDecimals(values)]));
}

function summedColumns<T>(columns: ColumnsType<T>): MobileColumn<T>[] {
  return shownColumns(columns).filter((column) => column.aggregate === "sum");
}

/**
 * 合计:`aggregate: "sum"` 的列对 `visible`(调用方已经按表头筛选过的行)求和,精确十进制。
 * 树形数据只加顶层行(父行已含子行的口径由宿主在数据里给);没有行、没有求和列时返回 `undefined`(不画合计)。
 * 求和列要有 `key` 或 `dataIndex`(合计按它认列)。
 */
export function clientTotals<T extends object>(visible: readonly T[], columns: ColumnsType<T> | undefined): TableTotals | undefined {
  if (!columns || visible.length === 0) return undefined;
  const summed = summedColumns(columns);
  if (summed.length === 0) return undefined;
  const totals: TableTotals = {};
  for (const column of summed) {
    const key = totalKeyOf(column);
    if (key !== undefined) totals[key] = columnSum(column, visible);
  }
  return totals;
}

/**
 * `ClientTable` 的合计:对表头筛选后的全部行(不止当前页)求和。没有求和列时不筛也不算;
 * 有求和列时筛一遍(`filterRows`,按内容缓存,与手机卡片、本地分页共用同一份结果)、按币种分组一遍,都是 O(n)。
 */
export function filteredTotals<T extends object>(rows: readonly T[], columns: ColumnsType<T> | undefined): TableTotals | undefined {
  if (!columns || rows.length === 0 || summedColumns(columns).length === 0) return undefined;
  return clientTotals(filterRows(rows, columns), columns);
}

/** 合计的一行:`page` = 本页合计,`all` = 全部合计,`only` = 一页放得下时唯一的「合计」。 */
export interface TotalsRow {
  kind: "page" | "all" | "only";
  label: string;
  totals: TableTotals;
}

export interface TotalsRowsArgs {
  /** 全部合计(筛选全集)。 */
  totals: TableTotals | undefined;
  /** 本页合计;服务端一页放得下时不给。 */
  pageTotals: TableTotals | undefined;
  /** 全部行数(服务端 `Page.total` / 本地筛选后的行数)。 */
  count: number | undefined;
  /** 当前页的行数。 */
  shown: number;
  labels: TableTotalLabels;
}

/**
 * 合计画几行(唯一规则):有本页合计且全部行数多于本页行数 →「本页合计」「全部合计」两行;
 * 否则一行「合计」(值 = 全部合计);没有全部合计 → 不画。
 */
export function totalsRows({ totals, pageTotals, count, shown, labels }: TotalsRowsArgs): TotalsRow[] {
  if (!totals) return [];
  if (!pageTotals || count === undefined || count <= shown) return [{ kind: "only", label: labels.total, totals }];
  return [
    { kind: "page", label: labels.pageTotal, totals: pageTotals },
    { kind: "all", label: labels.allTotal, totals },
  ];
}

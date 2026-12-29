"use client";

/**
 * 列选项 `merge`:相邻行的合并键相同就合成一格(antd「表格行 / 列合并」的 `onCell` → `rowSpan` 写法,
 * 首行的格子跨行,其余行给 `rowSpan: 0` 隐去)。
 *
 * 「相邻」按屏幕上的顺序算:表头筛选(`onFilter` + 当前筛选值)、排序(列上的比较函数)之后,再取当前页 ——
 * 与 antd 自己取 `pageData` 同一口径(`displayedRows`),所以排序、翻页后合并跟着走,不会跨页。
 * `mergeWithin` 指向另一列合并列(列 `key`,没有 `key` 时为 `dataIndex`):这一列只在那一列的合并范围内合并
 * (客户 → 合同:不同客户名下的同号合同不合成一格)。
 *
 * 不合并(列选项被忽略,单元格照常一行一格)的情形,由各表格算好交进来(`off`):
 *   - 虚拟滚动(显式 `virtual`;有合并列时不自动虚拟,见 `table-virtual`);
 *   - 可展开 / 树形(`expandable`,或行里带子行):展开出来的明细行 / 子行夹在合并范围中间,跨行的格子会盖住它们;
 *   - 手机卡片:每行一张卡,与今天相同;
 *   - 行拖拽排序(`sortable`)生效时(没有表头排序):拖动首行会带走跨行的格子;
 *   - 屏幕顺序这一层不知道时:`ClientTable` 里由 antd 自排的无 key 排序列、列上有 `onFilter` 却没有受控 `filteredValue`
 *     (`DensityTable` 由 `onChange` 记下,算已知)、多列排序(`sorter.multiple`)。`onCell` 拿不到 antd 实际画出的整页,
 *     只能逐格核对「序号处是这条记录」,所以顺序可能对不上的输入一律不合并,而不是合并错。
 * 空键(`null` / `undefined` / `""`)= 不知道,从不与相邻行相等。有合并列的表格关掉行动画(`motionWithMerge`):
 * 跨行的格子随首行淡出 / 闪动会让整组短暂失去这一列的值。悬停合并格高亮它跨的所有行、点击只激活首行,沿用 antd。
 * 宿主自己的 `onCell` 照常生效,两者合并;宿主返回了 `rowSpan` 就以宿主为准。
 */

import type { ColumnType, ColumnsType } from "antd/es/table";
import { useMemo } from "react";

import { columnKeyOf, filterRows, readCell, sortRows } from "./table-cards-columns";
import type { MobileColumn } from "./table-columns";
import type { TableSort } from "./table-query";

/** 列选项 `merge`:`true` = 按这一列 `dataIndex` 的值合并;函数 = 按行取合并键。键相同按 `Object.is` 判定。 */
export type ColumnMerge<T> = true | ((row: T) => unknown);

/** 跨行的格子(`rowSpan` > 1)带这个属性,测试与样式用。 */
export const MERGED_CELL_ATTR = "data-merged";

/** 叶子列 + 可能的 `children`(列组)。 */
export type Leaf<T> = MobileColumn<T> & { children?: ColumnsType<T> };

type CellProps = ReturnType<NonNullable<ColumnType<object>["onCell"]>>;

/** 叶子列(列组下钻),顺序同表头。 */
export function leavesOf<T>(columns: ColumnsType<T>): Leaf<T>[] {
  return (columns as readonly Leaf<T>[]).flatMap((column) => (column.children && column.children.length > 0 ? leavesOf(column.children) : [column]));
}

/** 有没有列写了 `merge`(列组下钻)。 */
export function hasMergeColumn(columns: readonly object[] | undefined): boolean {
  return columns !== undefined && leavesOf(columns as ColumnsType<object>).some((column) => Boolean(column.merge));
}

function mergeKeyOf<T>(column: Leaf<T>, row: T): unknown {
  return typeof column.merge === "function" ? column.merge(row) : readCell(row, column.dataIndex);
}

interface SpanContext<T> {
  rows: readonly T[];
  /** 只给 `mergeWithin` 按 id 找上级列(同 id 的取第一列);跨行结果一律按列对象认。 */
  byId: ReadonlyMap<string, Leaf<T>>;
  breaks: Map<Leaf<T>, readonly boolean[]>;
  visiting: Set<Leaf<T>>;
}

/** 空键(`null` / `undefined` / `""`)= 不知道,从不与任何行相等;函数键返回 `undefined` 即可让某行不参与合并。 */
function sameKey(key: unknown, previous: unknown): boolean {
  if (key === null || key === undefined || key === "") return false;
  return Object.is(key, previous);
}

/** 每行前面是否断开(第一行、键变了或为空、上级列在这里断开);上级列先算,成环时环上的那一环不再看上级。 */
function breaksOf<T>(column: Leaf<T>, context: SpanContext<T>): readonly boolean[] {
  const known = context.breaks.get(column);
  if (known) return known;
  context.visiting.add(column);
  const parent = column.mergeWithin === undefined ? undefined : context.byId.get(column.mergeWithin);
  const outer = parent && !context.visiting.has(parent) ? breaksOf(parent, context) : null;
  const keys = context.rows.map((row) => mergeKeyOf(column, row));
  const result = keys.map((key, index) => index === 0 || !sameKey(key, keys[index - 1]) || Boolean(outer?.[index]));
  context.visiting.delete(column);
  context.breaks.set(column, result);
  return result;
}

/** 断点 → 每行的 `rowSpan`:一段的首行 = 段长,段内其余行 = 0。 */
function spansOf(breaks: readonly boolean[]): readonly number[] {
  const spans = new Array<number>(breaks.length).fill(0);
  let run = 0;
  for (let index = breaks.length - 1; index >= 0; index -= 1) {
    run += 1;
    if (breaks[index]) {
      spans[index] = run;
      run = 0;
    }
  }
  return spans;
}

/** 合并列按 id 建索引(`mergeWithin` 用);同 id 的列取第一列。 */
function indexById<T>(merged: readonly Leaf<T>[]): Map<string, Leaf<T>> {
  const byId = new Map<string, Leaf<T>>();
  for (const column of merged) {
    const id = columnKeyOf(column);
    if (!byId.has(id)) byId.set(id, column);
  }
  return byId;
}

/** 每个合并列(按列对象认:没有 `key` / `dataIndex` 的列 id 会撞)在 `rows` 上的 `rowSpan`;纯函数,测试直接用。 */
export function mergeSpans<T>(rows: readonly T[], columns: ColumnsType<T>): ReadonlyMap<MobileColumn<T>, readonly number[]> {
  const merged = leavesOf(columns).filter((column) => Boolean(column.merge));
  const context: SpanContext<T> = { rows, byId: indexById(merged), breaks: new Map(), visiting: new Set() };
  return new Map(merged.map((column) => [column, spansOf(breaksOf(column, context))]));
}

/** 宿主的 `onCell` + 合并的 `rowSpan`(宿主给了 `rowSpan` 就不动);行对不上(序号处不是这条记录)时不合并这一格。 */
function mergedOnCell<T>(host: ColumnType<T>["onCell"], rows: readonly T[], spans: readonly number[]): NonNullable<ColumnType<T>["onCell"]> {
  return (record, index) => {
    const own: CellProps = host?.(record, index) ?? {};
    if (index === undefined || rows[index] !== record || own.rowSpan !== undefined) return own;
    const span = spans[index];
    if (span === 1) return own;
    return span > 1 ? ({ ...own, rowSpan: span, [MERGED_CELL_ATTR]: "true" } as CellProps) : { ...own, rowSpan: 0 };
  };
}

function withSpans<T>(columns: ColumnsType<T>, rows: readonly T[], spans: ReadonlyMap<MobileColumn<T>, readonly number[]>): ColumnsType<T> {
  return (columns as readonly Leaf<T>[]).map((column) => {
    if (column.children && column.children.length > 0) return { ...column, children: withSpans(column.children, rows, spans) };
    const own = spans.get(column);
    return own ? { ...column, onCell: mergedOnCell(column.onCell, rows, own) } : column;
  }) as ColumnsType<T>;
}

/** 列 + 屏上这一页的行 → 合并列换上算好 `rowSpan` 的 `onCell`。 */
export function applyMerge<T>(columns: ColumnsType<T>, rows: readonly T[]): ColumnsType<T> {
  return withSpans(columns, rows, mergeSpans(rows, columns));
}

/** 本地分页的位置;`total` 只在宿主给了服务端总数时有(与 antd 同:行数少于总数且不超过一页 = 行已是当前页)。 */
export interface MergePager {
  page: number;
  pageSize: number;
  total?: number;
}

export function pageRowsOf<T>(rows: readonly T[], pager: MergePager): readonly T[] {
  const size = pager.pageSize > 0 ? pager.pageSize : rows.length;
  const total = pager.total !== undefined && pager.total > 0 ? pager.total : rows.length;
  if (size === 0 || (rows.length < total && rows.length <= size)) return rows;
  const current = Math.min(Math.max(1, pager.page), Math.max(1, Math.ceil(total / size)));
  return rows.slice((current - 1) * size, current * size);
}

/** 屏上的行(与 antd 的 `pageData` 同一口径):表头筛选 → 排序 → 当前页。`pager` 为 `null` 时行已是当前页。 */
export function displayedRows<T>(rows: readonly T[], columns: ColumnsType<T>, sort: TableSort | null, pager: MergePager | null): readonly T[] {
  const sorted = sortRows(filterRows(rows, columns), columns, sort);
  return pager ? pageRowsOf(sorted, pager) : sorted;
}

/** 合并不适用的形态:手机卡片、虚拟表体、可展开 / 树形、屏幕顺序不可知。 */
export interface MergeBlockers {
  cards?: boolean;
  virtualHeight?: number;
  expandable?: unknown;
  unknownOrder?: boolean;
  /** 行拖拽排序(`sortable`):拖动生效时(没有表头排序)不合并 —— 拖动首行会带走跨行的格子,拖动段内行又拖不动它。 */
  sortable?: unknown;
  /** 表头排序生效中(拖拽因此停用)。 */
  sorted?: boolean;
}

export function mergeBlocked({ cards, virtualHeight, expandable, unknownOrder, sortable, sorted }: MergeBlockers): boolean {
  return [cards, virtualHeight !== undefined, expandable, unknownOrder, Boolean(sortable) && !sorted].some(Boolean);
}

/**
 * 屏幕顺序这一层能否还原:表头筛选有判定函数却没有当前值(antd 非受控筛选)、或列用多列排序(`sorter.multiple`)时
 * 不能 —— 宁可不合并,也不让跨行的格子盖住别的行。
 */
export function mergeOrderKnown<T>(columns: ColumnsType<T> | undefined): boolean {
  return columns === undefined || !leavesOf(columns).some((column) => (Boolean(column.onFilter) && column.filteredValue === undefined) || multipleSorter(column.sorter));
}

function multipleSorter(sorter: unknown): boolean {
  return typeof sorter === "object" && sorter !== null && (sorter as { multiple?: unknown }).multiple !== undefined;
}

/** 行动画(进入 / 退出 / 重排 / 闪烁)遇到跨行的格子会让整格淡出、闪动:有合并列的表格关掉行动画。 */
export function motionWithMerge(on: boolean, columns: readonly object[] | undefined): boolean {
  return on && !hasMergeColumn(columns);
}

function hasChildRows<T>(rows: readonly T[], childrenColumnName: string): boolean {
  return rows.some((row) => {
    const children = (row as Record<string, unknown>)[childrenColumnName];
    return Array.isArray(children) && children.length > 0;
  });
}

export interface MergeInput<T> {
  /** 交给 antd 的列;合并列在它上面换 `onCell`。`undefined`(列用 JSX 写)= 不合并,原样交回。 */
  columns: ColumnsType<T> | undefined;
  /** 算屏幕顺序用的列(带着当前筛选值 / 排序);缺省 = `columns`。 */
  viewColumns?: ColumnsType<T>;
  /** 交给 antd 的 `dataSource`。 */
  rows: readonly T[];
  sort: TableSort | null;
  /** 本地分页;`null` = `rows` 已是当前页(服务端分页)或不分页。 */
  pager: MergePager | null;
  off: boolean;
  /** 树形数据的子行字段(缺省 `children`):行里有子行就不合并。 */
  childrenColumnName?: string;
}

/** 合并列的 `onCell` 接线;没有合并列或不适用时原样返回 `columns`(不多一份列对象)。 */
export function useMergedColumns<T>({ columns, viewColumns, rows, sort, pager, off, childrenColumnName = "children" }: MergeInput<T>): ColumnsType<T> | undefined {
  const orderColumns = viewColumns ?? columns;
  const active = !off && hasMergeColumn(columns) && mergeOrderKnown(orderColumns) && !hasChildRows(rows, childrenColumnName);
  const page = pager?.page;
  const pageSize = pager?.pageSize;
  const total = pager?.total;
  const shown = useMemo(
    () => (active && orderColumns ? displayedRows(rows, orderColumns, sort, pageSize === undefined ? null : { page: page ?? 1, pageSize, total }) : null),
    [active, rows, orderColumns, sort, page, pageSize, total],
  );
  return useMemo(() => (shown && columns ? applyMerge(columns, shown) : columns), [columns, shown]);
}

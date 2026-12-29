/**
 * 三张表格共用的 antd 属性小函数:把 `?:` / `??` / `?.` 从 `DataTable` / `ClientTable` /
 * `DataTableShell` 里挪出来,压圈复杂度。行为与原先内联写法相同。
 */
import type { TableProps } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useMemo } from "react";

import type { WidthBudget } from "./width-budget";

type TableLayout = TableProps<object>["tableLayout"];

/** 有用户列宽时关掉列宽预算:宽度是用户定的,超出就横向滚动。 */
export function columnWidthBudget(sized: boolean, budget: WidthBudget | false | undefined): WidthBudget | false | undefined {
  return sized ? false : budget;
}

/** 定宽布局才把 `tableLayout` 交给 antd。 */
export function tableLayoutProps(tableLayout: TableLayout): Pick<TableProps<object>, "tableLayout"> {
  return tableLayout ? { tableLayout } : {};
}

/** 虚拟模式才打开 antd `Table.virtual`。 */
export function virtualTableProps(height: number | undefined): { virtual?: true } {
  return height === undefined ? {} : { virtual: true };
}

/** 卡片形态或虚拟表体时关掉行动画(虚拟行滚出视口会卸载)。 */
export function rowMotionOn(cards: boolean, virtualHeight: number | undefined): boolean {
  return !cards && virtualHeight === undefined;
}

export function expandChildrenName(expandable: { childrenColumnName?: string } | undefined): string | undefined {
  return expandable?.childrenColumnName;
}

export function antdComponentsOf<T>(antdProps: { components?: T } | undefined): T | undefined {
  return antdProps?.components;
}

export function pageItemsOf<T>(page: { items: readonly T[] } | null | undefined): readonly T[] | undefined {
  return page?.items;
}

export function pageTotalOf(page: { total: number } | null | undefined): number {
  return page?.total ?? 0;
}

export function overflowAttrOf(overflow: boolean): "true" | undefined {
  return overflow ? "true" : undefined;
}

export function rowsOrEmpty<T>(data: readonly T[] | null | undefined, empty: readonly T[]): readonly T[] {
  return data ?? empty;
}

export function densityOrContext<D>(explicit: D | undefined, context: D): D {
  return explicit ?? context;
}

export function rowCountOf(dataSource: readonly unknown[] | undefined): number {
  return dataSource?.length ?? 0;
}

export function columnsOrNone<T>(columns: ColumnsType<T> | undefined, none: ColumnsType<T>): ColumnsType<T> {
  return columns ?? none;
}

/** JSX 写列时 `columns` 不给,展开列版式也不接管。 */
export function expandColumnsOf<T>(given: ColumnsType<T> | undefined, laidOut: ColumnsType<T>): ColumnsType<T> | undefined {
  return given ? laidOut : undefined;
}

export function loadingWithoutRefresh<L>(refreshing: boolean, loading: L): L | false {
  return refreshing ? false : loading;
}

export function fallbackTestId(testId: string | undefined, fallback: string): string {
  return testId ?? fallback;
}

/* ---------- 表格分割线 ---------- */

/**
 * 表格分割线(0.87):横向 = 行上方一条加粗的行线(`rowDivider`,如日历矩阵里每周一之前),
 * 纵向 = 列一侧一条加粗的竖线(列选项 `divider: "start" | "end"`,如列组之间)。
 * 这里只给行 / 格子加类,线由 `table.css` 画(`--eui-table-divider-width` 缺省 2px、`--eui-table-divider-color`
 * 缺省 `--hairline-strong`,比表格行线深一档的中性灰,明暗主题各自取值);用 inset 阴影 + 已有的行线,不改行高列宽。
 * 四张表格(DensityTable / DataTable / ClientTable / DataTableShell)共用这一份实现。
 */

/** 行上方画分割线的行类。 */
export const ROW_DIVIDER_CLASS = "eui-row-divider";
/** 列起始侧 / 结束侧画竖分割线的格子类(表头、表体、合计行同一个)。 */
export const COLUMN_DIVIDER_CLASS = { start: "eui-col-divider-start", end: "eui-col-divider-end" } as const;

export type ColumnDivider = "start" | "end";

/** 行分割线判定:返回 true 时在这一行**上方**画线;第一行(index 0)忽略。`index` 同 antd `rowClassName` 的下标(当前页 / 当前数据内)。 */
export type RowDivider<T> = (record: T, index: number) => boolean;

/** 表格上的分割线属性(四张表格同名)。 */
export interface TableDividerProps<T> {
  /**
   * 横向分割线:返回 true 的行上方画一条加粗行线(第一行忽略),如日历矩阵在每周一之前分周。
   * 与宿主 `rowClassName` 合并,不覆盖;虚拟表体同样生效。不要在 `onCell` / `rowClassName` 里手写 border。
   */
  rowDivider?: RowDivider<T>;
}

type RowClassName<T> = TableProps<T>["rowClassName"];

/** 宿主 `rowClassName`(字符串 / 函数)+ 分割线行类;没给 `rowDivider` 时原样返回宿主值。 */
export function withRowDivider<T>(host: RowClassName<T>, rowDivider: RowDivider<T> | undefined): RowClassName<T> {
  if (!rowDivider) return host;
  return (record, index, indent) => {
    const hostClass = typeof host === "function" ? host(record, index, indent) : host;
    const divided = index > 0 && rowDivider(record, index);
    return [hostClass, divided ? ROW_DIVIDER_CLASS : undefined].filter(Boolean).join(" ");
  };
}

/** 记住上一次的组合函数:宿主两个值都没变时 antd 拿到同一个 `rowClassName`。 */
export function useRowDivider<T>(host: RowClassName<T>, rowDivider: RowDivider<T> | undefined): RowClassName<T> {
  return useMemo(() => withRowDivider(host, rowDivider), [host, rowDivider]);
}

interface DividerColumn {
  divider?: ColumnDivider;
  className?: string;
  children?: readonly DividerColumn[];
}

function joinClass(base: string | undefined, extra: readonly string[]): string | undefined {
  const all = [base, ...extra].filter(Boolean) as string[];
  const unique = Array.from(new Set(all.flatMap((name) => name.split(/\s+/)).filter(Boolean)));
  return unique.length > 0 ? unique.join(" ") : undefined;
}

function hasDivider(columns: readonly DividerColumn[]): boolean {
  return columns.some((column) => Boolean(column.divider) || (column.children ? hasDivider(column.children) : false));
}

/**
 * 列组上的 `divider` 落到组表头格,并传给组里第一个(start)/ 最后一个(end)叶子,让竖线贯穿表体。
 * `inherited` = 外层组传下来的侧。
 */
function dividedColumns(columns: readonly DividerColumn[], inherited: readonly ColumnDivider[]): DividerColumn[] {
  return columns.map((column, index) => {
    const sides = new Set<ColumnDivider>(column.divider ? [column.divider] : []);
    if (inherited.includes("start") && index === 0) sides.add("start");
    if (inherited.includes("end") && index === columns.length - 1) sides.add("end");
    const next: DividerColumn = sides.size > 0 ? { ...column, className: joinClass(column.className, [...sides].map((side) => COLUMN_DIVIDER_CLASS[side])) } : column;
    if (!column.children) return next;
    return { ...next, children: dividedColumns(column.children, [...sides]) };
  });
}

/** 任一形态的列数组(antd `ColumnsType<T>` 或 EasyUI `TableColumns<T>`);分割线只读 `divider` / `className` / `children`。 */
type AnyColumns = readonly object[] | undefined;

/**
 * 列选项 `divider` → 格子类(合进列的 `className`,antd 把它放到这一列的表头格与表体格;宿主的 `className` / `onCell` 照旧)。
 * 没有任何列写 `divider` 时原样返回(同一个数组)。返回类型与传入相同。
 */
export function withColumnDividers<C extends AnyColumns>(columns: C): C {
  if (!columns || !hasDivider(columns as readonly DividerColumn[])) return columns;
  return dividedColumns(columns as readonly DividerColumn[], []) as unknown as C;
}

export function useColumnDividers<C extends AnyColumns>(columns: C): C {
  return useMemo(() => withColumnDividers(columns), [columns]);
}

/** 叶子列已合进 `className` 的分割线类(合计行的格子沿用);宿主自写 `Table.Summary.Cell` 时用 `columnDividerClassName(side)`。 */
export function dividerClassesOf(column: { className?: string }): string | undefined {
  const names = (column.className ?? "").split(/\s+/).filter((name) => name === COLUMN_DIVIDER_CLASS.start || name === COLUMN_DIVIDER_CLASS.end);
  return names.length > 0 ? names.join(" ") : undefined;
}

/** 宿主自写合计行(`Table.Summary.Cell className`)时与列同侧的分割线类。 */
export function columnDividerClassName(side: ColumnDivider): string {
  return COLUMN_DIVIDER_CLASS[side];
}

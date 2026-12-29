"use client";

/**
 * 树形表首列的内容包装 —— 悬挂缩进的另一半(箭头那一半见 data-table-expand.tsx)。
 *
 * rc-table 把缩进 span、展开箭头和列的 render 结果平铺在同一个 td 里;缩进与箭头都是浮动,
 * 平铺的文字折行后会钻到浮动下面、从单元格左边重新起行。这里把箭头所在那一列的 render 结果
 * 包进 `display: flow-root` 的 span:它自成 BFC,整块让在浮动右边,所有行共用一条左边线
 * (叶子行 / 父行、任意缩进层级都成立,层级宽度由 rc-table 自己的缩进 span 给出)。
 *
 * 只动这一列的 `render`:单元格本身(td、固定列、`onCell`、rowSpan)完全交给 antd;
 * 旧写法 render 返回 `{ children, props }` 时只包 children;`ellipsis` 列的省略号由容器接手。
 * 找列的口径照抄 antd:跳过 `hidden`、勾选 / 展开占位列,给了 `screens`(`Grid.useBreakpoint()`)时
 * 也跳过当前断点下被 `responsive` 藏掉的列。万一找错列也无害:包装只是一个块级容器。
 */

import { Table, type Breakpoint } from "antd";
import type { ColumnGroupType, ColumnType, ColumnsType } from "antd/es/table";
import type { ExpandableConfig } from "antd/es/table/interface";
import { isValidElement, type ReactNode } from "react";

import { hasNestedRows, isEasyExpandIcon } from "./data-table-expand";

/** `ellipsis` 列:td 自己的 text-overflow 管不到块级子元素,省略号交给容器。 */
const CONTENT_CLASS = "flow-root min-w-0 [.ant-table-cell-ellipsis_&]:overflow-hidden [.ant-table-cell-ellipsis_&]:text-ellipsis";

/** 首列内容容器;宿主自己拼 antd Table 时也可以在首列 render 里直接用。 */
export function ExpandCellContent({ children, testId }: { children?: ReactNode; testId?: string }) {
  return (
    <span className={CONTENT_CLASS} data-part="expand-cell-content" data-test-id={testId}>
      {children}
    </span>
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) && !isValidElement(value);
}

type CellRender<T> = NonNullable<ColumnType<T>["render"]>;

/** 包一层的方式:拿到单元格原本的内容(已丢掉无效对象)、这一行与当前渲染序号,返回包好的节点。 */
export type CellWrapper<T> = (node: ReactNode, record: T, index: number) => ReactNode;

/** rc-table 把非元素、非数组的对象当空单元格;包进容器之前同样丢掉,免得 React 报错。 */
function cleanNode(node: unknown): ReactNode {
  return isPlainObject(node) ? null : (node as ReactNode);
}

/**
 * 换掉一列的 `render`,结果交给 `wrap` 包装;旧写法 render 返回 `{ children, props }` 时
 * props 原样交还 rc-table,只包 children。`column-placement` 的首列缩进也走这里。
 */
export function wrapColumnRender<T>(column: ColumnType<T>, wrap: CellWrapper<T>): ColumnType<T> {
  const original = column.render;
  const render: CellRender<T> = (value, record, index) => {
    if (!original) return wrap(cleanNode(value), record, index);
    const output: unknown = original(value, record, index);
    if (isPlainObject(output)) return { ...output, children: wrap(cleanNode(output.children), record, index) } as ReturnType<CellRender<T>>;
    return wrap(cleanNode(output), record, index);
  };
  return { ...column, render };
}

function wrapColumn<T>(column: ColumnType<T>): ColumnType<T> {
  return wrapColumnRender(column, (node) => <ExpandCellContent>{node}</ExpandCellContent>);
}

type ColumnEntry<T> = ColumnsType<T>[number];

/** 断点表:`Grid.useBreakpoint()` 的返回值。 */
export type ExpandScreens = Partial<Record<Breakpoint, boolean>>;

interface WalkState {
  left: number;
  selection: boolean;
  screens: ExpandScreens | undefined;
}

/** antd 在交给 rc-table 之前丢掉的响应式列(只看顶层列,与 antd 相同);没给断点表时不判断。 */
export function hiddenByScreen<T>(column: ColumnEntry<T>, screens: ExpandScreens | undefined, top: boolean): boolean {
  const responsive = (column as { responsive?: Breakpoint[] }).responsive;
  if (!top || !screens || !responsive) return false;
  return !responsive.some((point) => screens[point]);
}

/** rc-table 数叶子列时不算的:`hidden` 列、树形模式下被丢掉的 `EXPAND_COLUMN`、没开勾选时的 `SELECTION_COLUMN`、断点外的响应式列。 */
function skipped<T>(column: ColumnEntry<T>, state: WalkState, top: boolean): boolean {
  const raw = column as object;
  if (raw === Table.EXPAND_COLUMN) return true;
  if (raw === Table.SELECTION_COLUMN) return !state.selection;
  return Boolean((column as { hidden?: boolean }).hidden) || hiddenByScreen(column, state.screens, top);
}

/**
 * 箭头落在第几个叶子列(宿主 columns 口径)。照抄 antd 的换算:树形且没给 `expandIconColumnIndex`
 * 时有勾选列就是 1、否则 0;给了且有勾选列就减 1。勾选列由 antd 插在最前(除非宿主自己放了
 * `Table.SELECTION_COLUMN`),所以再扣掉它。
 */
function targetLeafIndex<T>(columns: ColumnsType<T>, configured: number | undefined, selection: boolean): number {
  const fallback = selection ? 1 : 0;
  const rcIndex = configured === undefined ? fallback : selection && configured > 0 ? configured - 1 : configured;
  const prepended = selection && !columns.some((column) => (column as object) === Table.SELECTION_COLUMN);
  return prepended ? rcIndex - 1 : rcIndex;
}

/** 命中的那一列换成 `replace` 的结果(可以是多列:`column-placement` 在它前面插箭头列)。 */
type LeafReplace<T> = (leaf: ColumnType<T>) => ColumnsType<T>;

function replaceNthLeaf<T>(columns: ColumnsType<T>, state: WalkState, top: boolean, replace: LeafReplace<T>): ColumnsType<T> {
  return columns.flatMap((column): ColumnsType<T> => {
    if (state.left < 0 || skipped(column, state, top)) return [column];
    const group = column as ColumnGroupType<T>;
    if (Array.isArray(group.children) && group.children.length > 0) {
      return [{ ...group, children: replaceNthLeaf(group.children, state, false, replace) }];
    }
    const hit = state.left === 0;
    state.left -= 1;
    return hit && (column as object) !== Table.SELECTION_COLUMN ? replace(column as ColumnType<T>) : [column];
  });
}

export interface ExpandLeafOptions<T> {
  expandable: ExpandableConfig<T>;
  selection: boolean;
  screens: ExpandScreens | undefined;
}

/**
 * 找到箭头所在的叶子列(口径同 antd,见 `targetLeafIndex`),换成 `replace` 的结果;
 * 找不到(下标越界、只剩勾选列)时原样返回。
 */
export function replaceExpandLeaf<T>(columns: ColumnsType<T>, options: ExpandLeafOptions<T>, replace: LeafReplace<T>): ColumnsType<T> {
  const { expandable, selection, screens } = options;
  const left = targetLeafIndex(columns, expandable.expandIconColumnIndex, selection);
  return left < 0 ? columns : replaceNthLeaf(columns, { left, selection, screens }, true, replace);
}

export interface ExpandCellOptions<T> {
  /** 已经过 `withDefaultExpandIcon` 的配置:只有 EasyUI 箭头(浮动方块)才包,宿主自定义箭头原样不动。 */
  expandable: ExpandableConfig<T> | undefined;
  /**
   * 当前数据有没有树形父行:直接给 `hasNestedRows` 的结果(一次渲染只扫一遍行),
   * 或给 `rows` 由这里自己算;两个都不给按「有」处理。没有父行时不包(表格不进树形模式)。
   */
  nested?: boolean;
  /** 当前数据;只在没给 `nested` 时用来算它。 */
  rows?: readonly T[];
  /** 表格有勾选列(antd 把它插在最前,箭头随之落到下一列)。 */
  selection?: boolean;
  /**
   * 当前断点(`Grid.useBreakpoint()`):给了就跳过 `responsive` 不匹配的列,与 antd 的取列一致。
   * 纯函数不订阅断点,不给时响应式隐藏列也算进去 —— `useExpandTree` 会替你给。
   */
  screens?: ExpandScreens;
}

/**
 * 要不要接管首列版式:只认 EasyUI 箭头的树形配置,且当前数据有父行
 * (`withExpandColumn` 用同一口径)。
 */
export function wantsExpandLayout<T>({ expandable, nested, rows }: ExpandCellOptions<T>): boolean {
  if (!expandable || expandable.expandedRowRender || !isEasyExpandIcon(expandable.expandIcon)) return false;
  return nested ?? (rows ? hasNestedRows(rows, expandable.childrenColumnName) : true);
}

/** 把箭头所在列的 render 结果包进 `ExpandCellContent`;不满足条件时原样返回 `columns`。 */
export function withExpandCellContent<T>(columns: ColumnsType<T>, options: ExpandCellOptions<T>): ColumnsType<T> {
  const { expandable, selection = false, screens } = options;
  if (!expandable || !wantsExpandLayout(options)) return columns;
  return replaceExpandLeaf(columns, { expandable, selection, screens }, (leaf) => [wrapColumn(leaf)]);
}

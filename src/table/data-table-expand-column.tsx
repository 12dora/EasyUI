"use client";

/**
 * 树形表的「展开列」版式(`expandPlacement="column"`)—— 默认的悬挂缩进(`"inline"`)之外的另一种排法。
 *
 * 混合数据(分组行懒加载子行 + 大量独立行)里,inline 版式为了让叶子行与父行对齐,每个叶子行都留
 * 一格占位,名称整体右移一格;独立行占多数时这条空槽很显眼。column 版式把 EasyUI 箭头挪进首列前面
 * 一条窄列(32px = 24px 按钮 + 两侧 4px,与 antd 勾选列同宽;整格可点),名称列齐左、不留占位。
 *
 * 机制(不和 antd 较劲):
 *   - 箭头列插在 antd 本来要放箭头的那个叶子列位置上,于是 `expandIconColumnIndex`(宿主给的或 antd
 *     的默认换算)天然指向箭头列,rc-table 就把缩进 span + 箭头画进这条窄列;
 *   - `indentSize` 置 0:rc-table 的缩进 span 没有宽度,窄列不会被层级撑宽;
 *   - 叶子行的箭头渲染成空(不画占位);
 *   - 层级感交给名称列:按行所在层级给内容加 `childIndent`(默认 16px / 级)的起始内边距。
 *     rc-table 的列 render 拿不到层级,这里按 `childrenColumnName` 自己扫一遍行,记下每行的层级。
 *
 * 只接管 EasyUI 箭头的树形配置(与悬挂缩进同一口径 `wantsExpandLayout`);宿主自定义箭头、
 * 没有父行的数据、`columns` 不给(JSX 子元素写列)时一律退回 inline 行为;`expandedRowRender` 明细行表
 * 不进展开列,箭头画进首个数据格(data-table-expand-row)。
 *
 * 列的稳定性:「有没有父行」在同一个表格实例里一旦为真就保持(`useStickyParents`),翻到一页全是
 * 独立行时箭头列照样留着,名称列不会随翻页左右跳、列位置也不会每页变。
 *
 * 宿主要注意的位置偏移(多出的是首列前的一列):
 *   - `Table.Summary.Cell index` 按「含箭头列」计,宿主原来的 `index={n}` 要写成 `n + 1`
 *     (或在汇总行开头补一个空 `Summary.Cell` 占住箭头列,key 可用 `EXPAND_COLUMN_KEY`);
 *   - 列一律给 `key` 或 `dataIndex`:antd 对两者都没有的列按位置认列(非受控排序 / 筛选状态),
 *     插列后位置整体后移。
 */

import { Grid } from "antd";
import type { ColumnType, ColumnsType, TableProps } from "antd/es/table";
import type { ExpandableConfig } from "antd/es/table/interface";
import { useMemo, useState, type HTMLAttributes, type MouseEvent, type ReactNode, type TdHTMLAttributes } from "react";

import { hasNestedRows, iconRowExpandable, markEasyExpandIcon, type TableExpandIconProps } from "./data-table-expand";
import { replaceExpandLeaf, wantsExpandLayout, wrapColumnRender, type ExpandScreens } from "./data-table-expand-cell";
import { useDetailExpand, wantsDetailArrow } from "./data-table-expand-row";
import { useExpandTree, type ExpandTree, type ExpandTreeOptions } from "./data-table-expand-tree";

/** 展开箭头放哪:`"inline"`(默认)与首列内容同格、悬挂缩进;`"column"` 单独一条窄列。 */
export type ExpandPlacement = "inline" | "column";

/** 箭头列的 `key`(宿主列别用这个 key;汇总行要占住箭头列时可拿它当 `Summary.Cell` 的 key)。 */
export const EXPAND_COLUMN_KEY = "__eui_expand__";
/** 箭头列宽:24px 按钮 + 两侧各 4px(`table.css` 里 `.eui-expand-column` 的内边距),与勾选列同宽。 */
export const EXPAND_COLUMN_WIDTH = 32;
/** 子行每级的内容缩进(px)。 */
export const DEFAULT_CHILD_INDENT = 16;

const EXPAND_COLUMN_CLASS = "eui-expand-column";

/** `ellipsis` 列:td 的 text-overflow 管不到块级子元素,省略号交给容器(同悬挂缩进的容器)。 */
const CONTENT_CLASS = "block min-w-0 [.ant-table-cell-ellipsis_&]:overflow-hidden [.ant-table-cell-ellipsis_&]:text-ellipsis";

type ChildRecord = Record<string, unknown>;

/** 每行的层级(顶层 0),按对象身份记;rc-table 交给 render 的就是数据里的同一个对象。 */
export function rowLevels<T>(rows: readonly T[], childrenColumnName: string | undefined): WeakMap<object, number> {
  const levels = new WeakMap<object, number>();
  fillRowLevels(levels, rows, childrenColumnName);
  return levels;
}

function fillRowLevels<T>(levels: WeakMap<object, number>, rows: readonly T[], childrenColumnName: string | undefined): void {
  const key = childrenColumnName ?? "children";
  const stack: { row: unknown; level: number }[] = rows.map((row) => ({ row, level: 0 }));
  // 用显式栈而不是递归:层级再深也不会爆栈,也不触发嵌套深度规则。
  for (let entry = stack.pop(); entry; entry = stack.pop()) {
    const { row, level } = entry;
    if (row === null || typeof row !== "object") continue;
    levels.set(row, level);
    const children = (row as ChildRecord)[key];
    if (Array.isArray(children)) for (const child of children) stack.push({ row: child, level: level + 1 });
  }
}

/**
 * 行 → 层级的查询;缓存里没有的行(宿主懒加载时原地 `row.children = fetched`,`rows` 身份没变)
 * 先按当前 `rows` 重扫一遍再查。每个查询函数最多重扫一次,真不在树里的行按顶层算。
 */
export function rowLevelLookup<T>(levels: WeakMap<object, number>, rows: readonly T[], childrenColumnName: string | undefined): (record: T) => number {
  const state = { rescanned: false };
  return (record) => {
    if (record === null || typeof record !== "object") return 0;
    const known = levels.get(record);
    if (known !== undefined || state.rescanned) return known ?? 0;
    state.rescanned = true;
    fillRowLevels(levels, rows, childrenColumnName);
    return levels.get(record) ?? 0;
  };
}

/** 名称列内容容器:按层级缩进;顶层不加内边距。宿主自己拼 antd Table 时也可以直接用。 */
export function ExpandColumnContent({ level, indent = DEFAULT_CHILD_INDENT, testId, children }: { level: number; indent?: number; testId?: string; children?: ReactNode }) {
  const offset = Math.max(0, level) * indent;
  return (
    <span className={CONTENT_CLASS} data-part="expand-column-content" data-test-id={testId} data-level={level} style={offset > 0 ? { paddingInlineStart: offset } : undefined}>
      {children}
    </span>
  );
}

/** 箭头列 th / td 上的结构标记(onCell 的返回值原样落到单元格上)。 */
const PART_PROPS: HTMLAttributes<HTMLElement> & TdHTMLAttributes<HTMLElement> & Record<"data-part", string> = {
  "data-part": "expand-column",
};

/**
 * 整格都是点击区:点在按钮以外的格子留白上,替按钮点一下(走按钮自己的展开 / 收起路径)。
 * 点歪了不再落到行上,所以这里也挡住冒泡;叶子行没有按钮,什么都不发生。
 */
function toggleFromCell(event: MouseEvent<HTMLElement>): void {
  if (event.target instanceof Element && event.target.closest('[data-part="expand-toggle"]')) return;
  const button = event.currentTarget.querySelector<HTMLElement>('[data-part="expand-toggle"]');
  if (!button) return;
  event.stopPropagation();
  button.click();
}

const CELL_PROPS = { ...PART_PROPS, onClick: toggleFromCell };

function startFixed<T>(leaf: ColumnType<T>): ColumnType<T>["fixed"] {
  const { fixed } = leaf;
  return fixed === true || fixed === "left" || fixed === "start" ? fixed : undefined;
}

/** 箭头列本身:无标题、固定宽;首列固定在起始侧时跟着固定,否则横向滚动时箭头会和名字分家。 */
function expandColumnOf<T>(leaf: ColumnType<T>): ColumnType<T> {
  return {
    key: EXPAND_COLUMN_KEY,
    width: EXPAND_COLUMN_WIDTH,
    fixed: startFixed(leaf),
    className: EXPAND_COLUMN_CLASS,
    onCell: () => CELL_PROPS,
    onHeaderCell: () => PART_PROPS,
    render: () => null,
  };
}

export interface ExpandColumnOptions<T> {
  /** 已经过 `withDefaultExpandIcon` / `withoutIdleExpandIcon` 的配置。 */
  expandable: ExpandableConfig<T> | undefined;
  /** 当前数据有没有树形父行(`hasNestedRows`);不给就按 `levels` 是否给了来算。 */
  nested?: boolean;
  /** 行 → 层级(`rowLevels`);不给时子行内容不缩进。 */
  levels?: WeakMap<object, number>;
  /** 行 → 层级的查询(`rowLevelLookup`,能补上懒加载进来的子行);给了就优先于 `levels`。 */
  levelOf?: (record: T) => number;
  /** 子行每级的内容缩进,默认 16px。 */
  childIndent?: number;
  /** 表格有勾选列。 */
  selection?: boolean;
  /** 当前断点(`Grid.useBreakpoint()`),同 `withExpandCellContent`。 */
  screens?: ExpandScreens;
}

/**
 * 叶子行不画占位:窄列里本来就没有要对齐的文字(`rowExpandable` 为假的行同样算叶子,见 `iconRowExpandable`)。
 * 父行箭头带上 `variant: "column"`:EasyUI 箭头都把
 * props 原样转给 `TableExpandIcon`,于是不浮动、不留端侧间距,列宽正好是 `EXPAND_COLUMN_WIDTH`。
 */
function withoutLeafPlaceholder<T>(expandable: ExpandableConfig<T>): ExpandableConfig<T> {
  const { expandIcon: icon, rowExpandable } = expandable;
  if (!icon) return expandable;
  const variant: Pick<TableExpandIconProps<T>, "variant"> = { variant: "column" };
  const expandIcon = markEasyExpandIcon<NonNullable<ExpandableConfig<T>["expandIcon"]>>((props) =>
    iconRowExpandable(props, rowExpandable) ? icon(Object.assign({}, props, variant)) : null,
  );
  return { ...expandable, expandIcon, indentSize: 0 };
}

/**
 * 把箭头挪进独立的窄列:在箭头所在叶子列前插 `EXPAND_COLUMN_KEY` 列,该列内容按层级缩进,
 * `indentSize` 置 0、叶子行不画占位。不满足条件(见文件头)时原样返回。
 */
export function withExpandColumn<T>(columns: ColumnsType<T>, options: ExpandColumnOptions<T>): ExpandTree<T> {
  const { expandable, levels, levelOf, childIndent = DEFAULT_CHILD_INDENT, selection = false, screens } = options;
  if (!expandable || !wantsExpandLayout({ expandable, nested: options.nested })) return { expandable, columns };
  const hit = { placed: false };
  const next = replaceExpandLeaf(columns, { expandable, selection, screens }, (leaf) => {
    hit.placed = true;
    const content = wrapColumnRender(leaf, (node, record) => (
      <ExpandColumnContent level={levelOf ? levelOf(record) : (levels?.get(record as object) ?? 0)} indent={childIndent}>
        {node}
      </ExpandColumnContent>
    ));
    return [expandColumnOf(leaf), content];
  });
  // 找不到落点(只剩勾选列等):不插列,保持 inline 行为,避免箭头画进别的列里还没有缩进。
  return hit.placed ? { expandable: withoutLeafPlaceholder(expandable), columns: next } : { expandable, columns };
}

const useBreakpoint = Grid.useBreakpoint as (refreshOnChange?: boolean) => ExpandScreens;

export interface ExpandLayoutOptions<T> extends ExpandTreeOptions<T> {
  /** 默认 `"inline"`(0.5.1 行为)。 */
  placement?: ExpandPlacement;
  /** `"column"` 时子行内容每级缩进,默认 16px。 */
  childIndent?: number;
  /** 表格的 `rowKey`:明细行表(`expandedRowRender`)的箭头画进数据格后,展开状态按它记(见 data-table-expand-row)。 */
  rowKey?: TableProps<T>["rowKey"];
}

/**
 * 「有没有父行」一旦为真就保持(只在 `active` 时):column 版式按页判定会让箭头列翻一页出现、
 * 再翻一页消失,名称列左右跳、列位置每页都变。setState 写在渲染里是 React 认可的派生状态写法,
 * 本次渲染直接用算好的值,下一次起由状态接手。
 */
function useStickyParents(active: boolean, current: boolean): boolean {
  const [seen, setSeen] = useState(false);
  if (active && current && !seen) setSeen(true);
  return current || (active && seen);
}

function hasResponsiveColumn<T>(columns: ColumnsType<T> | undefined): boolean {
  return Boolean(columns?.some((entry) => "responsive" in entry && entry.responsive));
}

function isColumnPlacement<T>(placement: ExpandPlacement | undefined, columns: ColumnsType<T> | undefined): boolean {
  return placement === "column" && columns !== undefined;
}

function expandChildrenNameOf<T>(expandable: ExpandableConfig<T> | undefined): string | undefined {
  return expandable?.childrenColumnName;
}

/** column 版式不要悬挂缩进的内容包装:列交给下面自己处理。 */
function skipInlineWrap<T>(column: boolean, columns: ColumnsType<T> | undefined): ColumnsType<T> | undefined {
  return column ? undefined : columns;
}

function refreshExpandScreens<T>(column: boolean, detail: boolean, columns: ColumnsType<T> | undefined): boolean {
  return (column || detail) && hasResponsiveColumn(columns);
}

interface FinishExpandLayout<T> {
  detail: boolean;
  detailTree: ExpandTree<T>;
  column: boolean;
  columns: ColumnsType<T> | undefined;
  levels: WeakMap<object, number> | undefined;
  rows: readonly T[] | undefined;
  childrenColumnName: string | undefined;
  childIndent: number | undefined;
  selection: boolean;
  screens: ExpandScreens;
  tree: ExpandTree<T>;
}

function finishExpandLayout<T>(args: FinishExpandLayout<T>): ExpandTree<T> {
  if (args.detail) return args.detailTree;
  const { column, columns, levels, tree } = args;
  if (!column || !columns || !levels) return tree;
  const levelOf = rowLevelLookup(levels, args.rows ?? [], args.childrenColumnName);
  // `useExpandTree` 已在没有父行时拿掉 EasyUI 箭头,这里按「有」处理即可(拿掉后自然不接管)。
  return withExpandColumn(columns, {
    expandable: tree.expandable,
    nested: true,
    levelOf,
    childIndent: args.childIndent,
    selection: args.selection,
    screens: args.screens,
  });
}

/**
 * `useExpandTree` 外加展开列版式与明细行表的数据格箭头;`DataTable` / `ClientTable` / `DataTableShell` 共用。
 * inline 时树形行与 `useExpandTree` 完全一致(按当前数据判定父行,与 0.5.1 相同)。
 */
export function useExpandLayout<T>({ placement, childIndent, rowKey, ...options }: ExpandLayoutOptions<T>): ExpandTree<T> {
  const { columns, rows, selection } = options;
  const column = isColumnPlacement(placement, columns);
  const childrenColumnName = expandChildrenNameOf(options.expandable);
  const current = useMemo(() => hasNestedRows(rows ?? [], childrenColumnName), [rows, childrenColumnName]);
  const nested = useStickyParents(column, current);
  const tree = useExpandTree<T>({ ...options, columns: skipInlineWrap(column, columns), nested });
  const levels = useMemo(() => (column ? rowLevels(rows ?? [], childrenColumnName) : undefined), [column, rows, childrenColumnName]);
  const detail = wantsDetailArrow(tree.expandable, columns);
  const screens = useBreakpoint(refreshExpandScreens(column, detail, columns));
  // 明细行表:箭头画进数据格(树形配置时原样返回,两条路互斥)。
  const detailTree = useDetailExpand<T>({ columns, expandable: tree.expandable, rows, rowKey, selection, screens });
  return finishExpandLayout({ detail, detailTree, column, columns, levels, rows, childrenColumnName, childIndent, selection, screens, tree });
}

/**
 * 卡片模式下对「列定义」的解读 —— 纯函数,不碰 React 状态,也不产生 JSX。
 *
 * 手机上没有表头,可列定义仍然是唯一的事实来源:标题/正文取哪几列、动作放哪里、
 * 哪些列参与检索与排序、in-memory 表格的 `onFilter` / `sorter` 怎么落地,全部从
 * `ColumnType` 上读出来。这样宿主一份列定义同时长出表格与卡片两种形态,不用写第二遍。
 */

import { isValidElement, type ReactNode } from "react";
import type { ColumnType, ColumnsType, TableProps } from "antd/es/table";
import type { CompareFn } from "antd/es/table/interface";

import type { DateRangeFilter } from "./date-range-column";
import { nodeText } from "./node-text";
import type { MobileColumn } from "./table-columns";
import { dateRangeFilters, type TableSort } from "./table-query";

/** 动作列默认的列 key(`DataTable` 的 `actions` 生成的就是它)。 */
export const DEFAULT_ACTIONS_KEY = "actions";

/** 列定义拆成卡片的三块:标题行、定义列表、底部动作行(动作列可能不止一列)。 */
export interface CardColumns<T> {
  title: MobileColumn<T> | null;
  fields: readonly MobileColumn<T>[];
  actions: readonly MobileColumn<T>[];
}

/**
 * antd 的 `ColumnsType` 含列组(`children`),卡片里没有两层表头这回事:直接把列组拍平成
 * 它的子列,否则那一组的数据在手机上会整片消失(列组自己既没有 `dataIndex` 也没有 `render`)。
 */
function plainColumns<T>(columns: ColumnsType<T>): readonly MobileColumn<T>[] {
  const flat: MobileColumn<T>[] = [];
  for (const column of columns as readonly (MobileColumn<T> & { children?: ColumnsType<T> })[]) {
    if (column.children && column.children.length > 0) flat.push(...plainColumns(column.children));
    else flat.push(column);
  }
  return flat;
}

/** 卡片上要画的列:同 `plainColumns`,但跳过 `hidden` 的列 / 列组(列设置里隐藏的、宿主写的 antd `hidden`),与表格同一口径。 */
export function shownColumns<T>(columns: ColumnsType<T>): readonly MobileColumn<T>[] {
  const visible = (columns as readonly (MobileColumn<T> & { children?: ColumnsType<T> })[]).filter((column) => column.hidden !== true);
  return visible.flatMap((column) => (column.children && column.children.length > 0 ? shownColumns(column.children) : [column]));
}

/**
 * 动作列 = 约定的 `actionsKey`,或显式 `kind: "actions"`,或钉在右侧且**没声明 kind** 的列。
 *
 * 最后一条是旧口径(表格里 `fixed: "right"` 就是动作列的写法),保留给没写 `kind` 的宿主;
 * 一旦声明了别的 `kind`(比如钉在右边的 `kind: "status"` 状态列),它就是普通字段,留在定义表里。
 */
export function isActionsColumn<T>(column: MobileColumn<T>, actionsKey: string): boolean {
  if (column.key === actionsKey || column.kind === "actions") return true;
  return column.fixed === "right" && column.kind === undefined;
}

/**
 * 标题列 = 显式 `mobile: "title"` 的列,否则第一列可见数据列。
 *
 * 选择列不在 `columns` 里(antd 的 `rowSelection` 自己生成),所以这里不用排除它。
 */
export function splitColumns<T>(columns: ColumnsType<T>, actionsKey: string): CardColumns<T> {
  const all = shownColumns(columns);
  // 动作列可以有好几列(一个没写 kind 的 `fixed: "right"` 列 + 一个操作列):全部收进底部那一行,
  // 丢掉任何一列都等于在手机上藏掉一个入口。
  const actions = all.filter((column) => isActionsColumn(column, actionsKey));
  const data = all.filter((column) => column.mobile !== "hidden" && !isActionsColumn(column, actionsKey));
  const title = data.find((column) => column.mobile === "title") ?? data[0] ?? null;
  return { title, fields: data.filter((column) => column !== title), actions };
}

/** 筛选参数名:列装饰器把 `key` 强制成 `param`,所以筛选回写也按 `key` 走。 */
export function columnKeyOf<T>(column: MobileColumn<T>): string {
  return String(column.key ?? sortKeyOf(column));
}

/** 排序 key:`dataIndex` 优先(服务端排序列的 key 就写在 `dataIndex` 上),否则列 `key`。 */
export function sortKeyOf<T>(column: MobileColumn<T>): string {
  return sortKeyFrom(column.dataIndex, column.key);
}

/**
 * 排序 key 的唯一口径(列定义、antd 排序结果 `field` / `columnKey`、`DataTableShell` 的排序串都走这里):
 * `dataIndex` 优先,路径写法拼成 `a.b`;没有 `dataIndex` 取列 `key`;都没有是 `""`。
 */
export function sortKeyFrom(dataIndex: unknown, key: unknown): string {
  if (Array.isArray(dataIndex)) return dataIndex.join(".");
  if (dataIndex !== undefined && dataIndex !== null) return String(dataIndex);
  return key === undefined || key === null ? "" : String(key);
}

/** 列标题的纯文本(下拉选项、输入框 placeholder 用);标题是渲染函数时退回列 key。 */
export function columnTitleText<T>(column: MobileColumn<T>): string {
  const { title } = column;
  if (typeof title === "string" || typeof title === "number") return String(title);
  return columnKeyOf(column);
}

/** 列标题节点(卡片里的 `dt`);渲染函数形态的标题拿不到表头上下文,退回纯文本。 */
export function columnTitleNode<T>(column: MobileColumn<T>): ReactNode {
  const { title } = column;
  if (typeof title === "function") return columnTitleText(column);
  return title as ReactNode;
}

/** `dataIndex` 取值,支持 `["a","b"]` 这种路径写法。 */
export function readCell<T>(record: T, dataIndex: ColumnType<T>["dataIndex"]): unknown {
  if (dataIndex === undefined || dataIndex === null) return record;
  const path = Array.isArray(dataIndex) ? dataIndex : [dataIndex];
  let cursor: unknown = record;
  for (const step of path) {
    if (cursor === null || typeof cursor !== "object") return undefined;
    cursor = (cursor as Record<string, unknown>)[String(step)];
  }
  return cursor;
}

/**
 * `render` 允许返回 `{ children, props }`(合并单元格)而不是节点;卡片里只要 children。
 * 这里按结构判断而不是 import antd 内部的 `RenderedCell`(它住在 `@rc-component/table`,
 * 是 antd 的传递依赖,直接引会把私有路径焊进来)。
 */
function renderedNode(rendered: unknown): ReactNode {
  if (rendered !== null && typeof rendered === "object" && !isValidElement(rendered) && "children" in rendered) {
    return (rendered as { children?: ReactNode }).children ?? null;
  }
  return rendered as ReactNode;
}

/**
 * 只放 React 真的画得出来的东西:基本类型、React 元素,以及整条都合法的数组。
 *
 * 别的(普通对象、Date、Map……)一律当空。卡片里这些值本来就没有展示形态,而直接塞给 React
 * 会当场抛 "Objects are not valid as a React child" —— 整页白屏,只因为某一列多了个没
 * `render` 的对象字段。rc-table 在表格那边也是同样的保守做法。
 */
function renderableNode(value: unknown): ReactNode {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;
  if (isValidElement(value)) return value;
  if (Array.isArray(value)) return value.every(isRenderable) ? (value as ReactNode) : null;
  return null;
}

function isRenderable(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "object") return isValidElement(value) || (Array.isArray(value) && value.every(isRenderable));
  return typeof value !== "function" && typeof value !== "symbol";
}

/**
 * 单元格内容:和表格里完全一样的 `render(value, record, index)` 调用;
 * 列上给了卡片专用的 `cardRender` 就改用它(同样的参数)。
 *
 * 既没有 `dataIndex` 也没有 `render` 的列(占位列、只声明 `width` 的列)什么都不画 ——
 * 否则 `dataIndex` 缺省取的是**整行记录**,卡片会拿一个对象去渲染。
 */
export function cellOf<T>(column: MobileColumn<T>, record: T, index: number): ReactNode {
  const hasDataIndex = column.dataIndex !== undefined && column.dataIndex !== null;
  if (!hasDataIndex && !column.render && !column.cardRender) return null;
  const value = readCell(record, column.dataIndex);
  if (column.cardRender) return renderableNode(column.cardRender(value, record, index));
  if (!column.render) return renderableNode(value);
  return renderableNode(renderedNode(column.render(value, record, index)));
}

/**
 * 单元格的纯文本(给 aria-label 用),与 `withEllipsis` 取 `title` 同一口径(`nodeText`:含检索高亮、
 * 只包一段文字的元素);纯空白与更复杂的节点返回 `null`。
 */
export function cellText(node: ReactNode): string | null {
  const text = nodeText(node);
  return text?.trim() ? text : null;
}

/** 表格里"无值"的占位符(`formatMoney` 等格式化函数解析失败时的缺省 fallback)。 */
export const EMPTY_PLACEHOLDER = "—";

/** 纯空白或占位符 `—` 的字符串:桌面表格里是对齐用的占位,卡片里没有信息量。 */
function isPlaceholderText(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const text = value.trim();
  return text === "" || text === EMPTY_PLACEHOLDER;
}

/**
 * 只包着占位文字的元素(`<span className="text-ink-faint">—</span>` 这类宿主写法、检索高亮后的 `—`)。
 * 文字按 `nodeText` 取,只看一层:更深 / 更复杂的结构猜不准,宁可留着。
 */
function isPlaceholderElement(node: ReactNode): boolean {
  return isValidElement(node) && isPlaceholderText(nodeText(node, 1));
}

/**
 * 空单元格不占卡片的一行(桌面表格里是留白,手机上是一条纯噪声的定义项)。
 *
 * `placeholders`(默认 `true`)把纯空白、占位符 `—` 以及只包着它们的元素也算空;
 * 传 `false` 退回旧口径,只认 `null` / `undefined` / `""` / `false`。
 */
export function isEmptyCell(node: ReactNode, placeholders = true): boolean {
  if (node === null || node === undefined || node === "" || node === false) return true;
  if (!placeholders) return false;
  return isPlaceholderText(node) || isPlaceholderElement(node);
}

/** 一列在一张卡上的内容。 */
export interface CardCell<T> {
  column: MobileColumn<T>;
  cell: ReactNode;
}

/**
 * 一组列在某一行上的卡片内容,去掉空单元格。
 *
 * `emptyValue: "show"` 的列始终保留(宿主明确要在手机上看到"—"/"无"这一行);
 * `hideEmpty` 为 `false` 时只丢 `null` / `undefined` / `""` / `false`(旧行为)。
 */
export function cardCellsOf<T>(
  columns: readonly MobileColumn<T>[],
  row: { record: T; index: number },
  hideEmpty: boolean,
): CardCell<T>[] {
  return columns
    .map((column) => ({ column, cell: cellOf(column, row.record, row.index) }))
    .filter(({ column, cell }) => column.emptyValue === "show" || !isEmptyCell(cell, hideEmpty));
}

/**
 * 受控筛选列:`filteredValue` 有定义(装饰器无选择时给 `null`,不是 `undefined`)。
 * 受控检索列(`controlledSearchColumn`)不算:它的值归宿主,不随别的筛选写回表格的筛选回调。
 *
 * 日期区间列不算:它的列 key 是合成的、不是查询参数,两个真正的 key 由 `dateRangePatchOf` 写。
 */
function filteredColumns<T>(columns: ColumnsType<T>): readonly MobileColumn<T>[] {
  return plainColumns(columns).filter((column) => column.filteredValue !== undefined && !column.dateRange && !column.searchSubmit);
}

/**
 * 去掉受控检索列(`controlledSearchColumn`,带 `searchSubmit` 标记)的筛选值:它的关键词只在宿主手里,
 * antd 的 `onChange` 改别的筛选时会把它的受控 `filteredValue` 一并报上来,不能因此写进 `TableQuery` / URL 或 `onFilters`。
 */
export function withoutControlledSearch<T, V>(columns: ColumnsType<T> | undefined, filters: Record<string, V>): Record<string, V> {
  const controlled = new Set(plainColumns(columns ?? []).filter((column) => column.searchSubmit).map((column) => columnKeyOf(column)));
  if (controlled.size === 0) return filters;
  return Object.fromEntries(Object.entries(filters).filter(([key]) => !controlled.has(key)));
}

/**
 * 表头检索列(`searchColumn` / `clientSearchColumn` 产出的 `filterDropdown`)。
 *
 * 日期区间列(`dateRangeColumn`)与实体列(`entityColumn`)同样有 `filterDropdown`,但它们不是关键词:
 * 带 `dateRange` / `entityFilter` 标记的列不算检索列,由 `dateRangesOf` / `entityColumnsOf` 另行接走。
 */
export function searchColumnsOf<T>(columns: ColumnsType<T>): readonly MobileColumn<T>[] {
  return shownColumns(columns).filter((column) => column.filterDropdown !== undefined && !column.dateRange && !column.entityFilter);
}

/** 实体筛选列(`entityColumn` 产出、带 `entityFilter` 标记):手机工具条里换成同一个远程选择器。 */
export function entityColumnsOf<T>(columns: ColumnsType<T>): readonly MobileColumn<T>[] {
  return shownColumns(columns).filter((column) => column.entityFilter !== undefined);
}

/** 日期区间列(`dateRangeColumn` 产出、带 `dateRange` 标记)的区间状态,附上列标题的纯文本。 */
export function dateRangesOf<T>(columns: ColumnsType<T>): readonly (DateRangeFilter & { title: string })[] {
  return shownColumns(columns).flatMap((column) =>
    column.dateRange ? [{ ...column.dateRange, title: columnTitleText(column) }] : [],
  );
}

/** 枚举筛选列(`filterColumn` 产出的 `filters`)。 */
export function optionColumnsOf<T>(columns: ColumnsType<T>): readonly MobileColumn<T>[] {
  return shownColumns(columns).filter((column) => column.filters !== undefined && !column.filterDropdown);
}

/**
 * 可排序列(客户端 `sorter` 函数或服务端 `sorter: true`),且有排序 key(`dataIndex` 或 `key`)。
 * 没有 key 的可排序列认不出是哪一列,不进排序状态(卡片下拉不列它,`onSortChange` 也不报它)。
 */
export function sortColumnsOf<T>(columns: ColumnsType<T>): readonly MobileColumn<T>[] {
  return plainColumns(columns).filter((column) => Boolean(column.sorter) && sortKeyOf(column) !== "");
}

/** `sort` 是否对得上某个可排序列;对不上(旧书签、列已删)等于没排序。 */
export function sortMatches<T>(columns: ColumnsType<T>, sort: TableSort | null): boolean {
  return sort !== null && sortColumnsOf(columns).some((column) => sortKeyOf(column) === sort.key);
}

/**
 * 一次筛选改动 → 一份完整的 patch。
 *
 * 和 antd `onChange` 的 `filters` 同一口径:带上**每一个**受控筛选列的当前值(没选的给
 * 空数组,表示清空),只把被改动的那一列换成新值。宿主因此不需要区分改动来自表头还是卡片。
 */
export function filterPatchOf<T>(
  columns: ColumnsType<T>,
  param: string,
  values: readonly string[],
): Record<string, string[]> {
  const patch: Record<string, string[]> = {};
  for (const column of filteredColumns(columns)) {
    patch[columnKeyOf(column)] = (column.filteredValue ?? []).map((value) => String(value));
  }
  patch[param] = [...values];
  return patch;
}

/** 卡片检索框提交新关键词:同 `filterPatchOf`(建议选中的 id 不随关键词变,与表头漏斗一致)。 */
export function searchPatchOf<T>(columns: ColumnsType<T>, column: MobileColumn<T>, value: string): Record<string, string[]> {
  return filterPatchOf(columns, columnKeyOf(column), value ? [value] : []);
}

/**
 * 一次日期区间改动 → 一份完整的 patch:其余受控筛选列照旧带上(与 `filterPatchOf` 同一口径),
 * 区间的两个 key 一起写(开放的一端给空数组,即清掉)。
 */
export function dateRangePatchOf<T>(
  columns: ColumnsType<T>,
  range: DateRangeFilter,
  from: string,
  to: string,
): Record<string, string[]> {
  return { ...filterPatchOf(columns, range.fromKey, []), ...dateRangeFilters(range.fromKey, range.toKey, from, to) };
}

/** 某列当前的检索/筛选值。 */
export function filterValuesOf<T>(column: MobileColumn<T>): string[] {
  return (column.filteredValue ?? []).map((value) => String(value));
}

/** 检索框里的已应用关键词;只带建议的列(没有关键词)的 `filteredValue` 是选中的 id,不能当关键词。 */
export function keywordOf<T>(column: MobileColumn<T>): string {
  return column.searchSuggest?.keyword === false ? "" : (filterValuesOf(column)[0] ?? "");
}

/** 客户端比较函数;`sorter: true`(服务端排序)返回 `null`。 */
function compareOf<T>(column: MobileColumn<T>): CompareFn<T> | null {
  const { sorter } = column;
  if (typeof sorter === "function") return sorter as CompareFn<T>;
  if (sorter && typeof sorter === "object" && typeof sorter.compare === "function") return sorter.compare;
  return null;
}

type RowPredicate<T> = NonNullable<MobileColumn<T>["onFilter"]>;

type FilterKey = Parameters<RowPredicate<unknown>>[0];

/** 一列生效中的客户端筛选:列 key、已应用的值(比较用的字符串 + 交给判定函数的原值)、判定函数(按引用认)。 */
interface ActiveFilter<T> {
  key: string;
  values: readonly string[];
  keys: readonly FilterKey[];
  onFilter: RowPredicate<T>;
}

type FilterOption = { value: FilterKey; children?: readonly FilterOption[] };

function optionValues(options: readonly FilterOption[] | undefined, into: Map<string, FilterKey>): Map<string, FilterKey> {
  for (const option of options ?? []) {
    if (!into.has(String(option.value))) into.set(String(option.value), option.value);
    optionValues(option.children, into);
  }
  return into;
}

/**
 * 与 antd 同一口径把已应用的值还原成选项上的原值:`filters: [{ value: 1 }]` 的判定函数拿到数字 1 而不是 `"1"`
 * (antd 在表格里也是这样还原的);对不上任何选项的值原样交出。
 */
function predicateKeysOf<T>(column: MobileColumn<T>): readonly FilterKey[] {
  const values = column.filteredValue ?? [];
  if (!Array.isArray(column.filters)) return values;
  const known = optionValues(column.filters as readonly FilterOption[], new Map());
  return values.map((value) => known.get(String(value)) ?? value);
}

function activeFiltersOf<T>(columns: ColumnsType<T>): ActiveFilter<T>[] {
  return plainColumns(columns).flatMap((column) => {
    const values = filterValuesOf(column);
    if (!column.onFilter || values.length === 0) return [];
    return [{ key: columnKeyOf(column), values, keys: predicateKeysOf(column), onFilter: column.onFilter }];
  });
}

function sameStrings(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function sameFilters<T>(a: readonly ActiveFilter<T>[], b: readonly ActiveFilter<T>[]): boolean {
  return a.length === b.length && a.every((entry, index) => entry.key === b[index].key && entry.onFilter === b[index].onFilter && sameStrings(entry.values, b[index].values));
}

/** 每份 `rows` 数组上一次的筛选结果(合计、卡片、本地分页的页数夹取共用这一份)。 */
const filteredCache = new WeakMap<object, { filters: readonly ActiveFilter<never>[]; rows: readonly unknown[] }>();

/**
 * 表头筛选的行过滤 —— 表格模式下这是 antd 干的活(`onFilter`),卡片模式没有 antd Table,
 * 所以在这里按同样的语义补上:每一列都要命中,列内多选是"命中任意一个"。
 * 没有 `onFilter` 的列(服务端筛选)不参与,行由后端给。
 *
 * 按内容缓存:同一个 `rows` 数组、生效的筛选列(key + 已应用的值 + `onFilter` 引用)都没变时交回上一次的结果,
 * 宿主每次渲染给新的 `columns` 不重算;换了判定函数(语言、口径变了)就重算。
 */
export function filterRows<T>(rows: readonly T[], columns: ColumnsType<T>): readonly T[] {
  const filters = activeFiltersOf(columns);
  if (filters.length === 0) return rows;
  const hit = filteredCache.get(rows);
  if (hit && sameFilters(hit.filters as readonly ActiveFilter<T>[], filters)) return hit.rows as readonly T[];
  const result = rows.filter((row) => filters.every(({ keys, onFilter }) => keys.some((value) => onFilter(value, row))));
  filteredCache.set(rows, { filters: filters as readonly ActiveFilter<never>[], rows: result });
  return result;
}

/** 排序列的客户端比较函数(按排序 key 找叶子列);没有这一列、或它是服务端排序(`sorter: true`)时 `null`。 */
export function sortComparatorOf<T>(columns: ColumnsType<T>, key: string): CompareFn<T> | null {
  const column = plainColumns(columns).find((entry) => sortKeyOf(entry) === key);
  return column ? compareOf(column) : null;
}

/** 按比较函数排序(新数组);`compare` 为 `null` 时原样返回,行由后端排好。 */
export function sortRowsWith<T>(rows: readonly T[], compare: CompareFn<T> | null, order: TableSort["order"]): readonly T[] {
  if (!compare) return rows;
  const sortOrder = order === "asc" ? "ascend" : "descend";
  const direction = order === "asc" ? 1 : -1;
  return [...rows].sort((left, right) => compare(left, right, sortOrder) * direction);
}

/** 客户端排序;服务端排序列(`sorter: true`)直接返回原序,行由后端排好。 */
export function sortRows<T>(rows: readonly T[], columns: ColumnsType<T>, sort: TableSort | null): readonly T[] {
  if (!sort) return rows;
  return sortRowsWith(rows, sortComparatorOf(columns, sort.key), sort.order);
}

/** 受控表头筛选的快照:每个有选择的叶子列一项(列 key,列组按路径;已应用的值)。 */
export type FilterSnapshot = readonly (readonly [string, readonly string[]])[];

/**
 * 屏上是哪些行:每一列(列组下钻到叶子列)的受控表头筛选。没有选择(`null` / `[]`)的列不计,
 * 所以「没选」与选了空串 `[""]` 不同;值挂在列 key 上,换了是哪一列在筛也算变化。
 */
export function filterSnapshotOf<T>(columns: ColumnsType<T>, path = ""): FilterSnapshot {
  return columns.flatMap((column, index): FilterSnapshot => {
    const leaf = column as ColumnType<T> & { children?: ColumnsType<T> };
    const key = `${path}${String(leaf.key ?? leaf.dataIndex ?? index)}`;
    if (leaf.children && leaf.children.length > 0) return filterSnapshotOf(leaf.children, `${key}/`);
    const values = leaf.filteredValue;
    return values && values.length > 0 ? [[key, values.map((value) => String(value))]] : [];
  });
}

/**
 * 行 key 的收窄类型:保留 React 19 `Key` 支持的 `string | number | bigint`,与桌面表格共享同一类型,
 * 仅在落入 DOM 属性时字符串化;symbol 等非 React 键再 `String()` 收窄。
 */
export type CardRowKey = string | number | bigint;

/** 行 key:与 antd `rowKey` 同一口径(函数 / 字段名 / 默认 `key` 字段),保留 `string | number | bigint` 原类型。 */
export function rowKeyOf<T extends object>(
  rowKey: TableProps<T>["rowKey"],
  record: T,
  index: number,
): CardRowKey {
  if (typeof rowKey === "function") return narrowKey(rowKey(record, index), index);
  const field = typeof rowKey === "string" ? rowKey : "key";
  return narrowKey((record as Record<string, unknown>)[field], index);
}

function narrowKey(value: unknown, index: number): CardRowKey {
  if (typeof value === "string" || typeof value === "number" || typeof value === "bigint") return value;
  if (value === undefined || value === null) return index;
  return String(value);
}

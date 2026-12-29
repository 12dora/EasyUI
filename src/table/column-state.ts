/**
 * 列状态模型(纯计算, 不依赖 React):用户调过的列顺序、隐藏列、列宽。
 *
 * - 形状 `{ order, hidden, widths }` 只记列 key(`key` → `dataIndex`),不记列定义本身;
 * - 读回时按 key 合并(`resolveColumnState`):新版本加的列按缺省位置插回,删掉的列直接丢弃,
 *   存下的状态因此能跨发版沿用,不必做迁移;
 * - 钉住的列(`fixed`)、`required` 列、动作列不能隐藏,也不参与排序(钉在左 / 右的列留在两端,
 *   sticky 定位才不会错位);
 * - 有筛选值(`filteredValue`)的列不能隐藏:隐藏后表头的筛选控件跟着消失,筛选却照样生效,用户没处清除;
 * - 列宽记叶子列(列组里的叶子列同样记);有任一用户列宽时整张表改 `tableLayout="fixed"`,横向宽度 =
 *   各列宽之和、不再撑满容器(见 `table-scroll.ts`)。
 *
 * 持久化沿用 `saved-filters-store` 的写法:读写都包 try/catch,隐私模式 / 配额满 / 内容损坏
 * 一律当作没有存过、写入静默失败。
 */
import type { ColumnsType } from "antd/es/table";

import { actionsFitMarkOf } from "./cell-controls";
import { COLUMN_WIDTH } from "./column-preset-base";
import { headerMinWidthOf } from "./node-text";
import { columnKeyOf, columnTitleText, filterValuesOf } from "./table-cards-columns";
import type { MobileColumn } from "./table-columns";
import { isEndFixed } from "./width-budget";

export { headerMinWidthOf } from "./node-text";

/** 用户调过的列布局;三项都只记差异之外的「用户值」,空状态 = 缺省布局。 */
export interface ColumnState {
  /** 可排序列的顺序(列 key);没列出的列按缺省位置插回。 */
  order: readonly string[];
  /** 被隐藏的列 key。 */
  hidden: readonly string[];
  /** 用户列宽(px),按列 key。 */
  widths: Readonly<Record<string, number>>;
  /**
   * `widths` 里哪些是第一次拖宽时按屏幕量到、补进来的(不是用户定的);用户再改这一列即移出。
   * 双击恢复后只剩这些时整张表回到自动布局。旧数据没有这一项 = 全是用户定的。
   */
  measured?: readonly string[];
}

export const EMPTY_COLUMN_STATE: ColumnState = { order: [], hidden: [], widths: {} };

type AnyColumn<T> = MobileColumn<T> & { children?: ColumnsType<T> };

/** 没写 `kind`、也没有 `minWidth` 的列,拖动的最小宽度。 */
export const DEFAULT_MIN_COLUMN_WIDTH = 64;
/** 拖动 / 按键的宽度上限(px),也是拖柄的 `aria-valuemax`。 */
export const MAX_COLUMN_WIDTH = 1600;

/** 表格组件加的工具列 key(`SORT_COLUMN_KEY` / `EXPAND_COLUMN_KEY`;写字面量免得 column-state 反向依赖组件文件)。 */
export const TOOL_COLUMN_KEYS: ReadonlySet<string> = new Set(["__eui_sort__", "__eui_expand__"]);

/** 列 id:`key` → `dataIndex`;两者都没有时为空串(这种列不进列状态)。 */
export function columnIdOf<T>(column: MobileColumn<T>): string {
  return column.key === undefined && column.dataIndex === undefined ? "" : columnKeyOf(column);
}

function isWidth(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/** 用户主动拖窄列宽时的硬下限:列的 `minWidth` → 预设宽度(`COLUMN_WIDTH[kind]`)→ `DEFAULT_MIN_COLUMN_WIDTH`。 */
export function resizeFloorOf<T>(column: MobileColumn<T>): number {
  if (isWidth(column.minWidth)) return column.minWidth;
  const preset = column.kind && column.kind !== "text" && column.kind !== "actions" ? COLUMN_WIDTH[column.kind] : undefined;
  return isWidth(preset) ? preset : DEFAULT_MIN_COLUMN_WIDTH;
}

/** 列的最小宽度 = max(值类型预设宽, 表头标题 + 图标槽 + 内边距, 64px);`edge` = 首 / 末数据列(见 `edgeLeavesOf`)。 */
export function minWidthOf<T>(column: MobileColumn<T>, edge = false): number {
  return Math.max(resizeFloorOf(column), headerMinWidthOf(column, edge));
}

/** 钉在哪一侧:`true` / `"left"` / `"start"` 算起始侧。 */
function fixedSide<T>(column: MobileColumn<T>): "start" | "end" | null {
  const { fixed } = column;
  if (isEndFixed(fixed)) return "end";
  return fixed ? "start" : null;
}

/** 不能隐藏、不参与排序的列:钉住的、`required` 的、动作列。 */
export function isLockedColumn<T>(column: MobileColumn<T>): boolean {
  return fixedSide(column) !== null || column.required === true || column.kind === "actions";
}

/** 列(或列组里任一叶子列)有筛选值:不能隐藏。 */
export function hasActiveFilter<T>(column: AnyColumn<T>): boolean {
  if (filterValuesOf(column).length > 0) return true;
  return (column.children as readonly AnyColumn<T>[] | undefined)?.some(hasActiveFilter) ?? false;
}

/** 列设置里的一项。 */
export interface ColumnSettingsItem {
  id: string;
  title: string;
  /** 钉住 / 必显:勾选框禁用、不在排序列表里。 */
  locked: boolean;
  /** 钉在起始侧(列表里排在最上面,同表格)。 */
  start: boolean;
  /** 有筛选值:勾选框禁用(仍可排序)。 */
  filtered: boolean;
}

/** 列设置能列出的项(顶层、有 id 的列,按缺省顺序)。 */
export function settingsItemsOf<T>(columns: ColumnsType<T>): ColumnSettingsItem[] {
  return (columns as readonly AnyColumn<T>[]).flatMap((column) => {
    const id = columnIdOf(column);
    if (!id) return [];
    return [{ id, title: columnTitleText(column), locked: isLockedColumn(column), start: fixedSide(column) === "start", filtered: hasActiveFilter(column) }];
  });
}

/** 叶子列(列组下钻),有 id 的才算。 */
function leafColumnsOf<T>(columns: readonly AnyColumn<T>[]): AnyColumn<T>[] {
  return columns.flatMap((column) => {
    if (column.children) return leafColumnsOf(column.children as readonly AnyColumn<T>[]);
    return columnIdOf(column) ? [column] : [];
  });
}

function clampWidth(width: number, min: number): number {
  return Math.min(MAX_COLUMN_WIDTH, Math.max(Math.round(width), min));
}

/**
 * 按 key 合并顺序:`saved` 里仍存在的 key 按存下的顺序,新出现的 key 插到它缺省位置上的前一个邻居之后
 * (没有邻居就放最前)。
 */
export function mergeOrder(defaults: readonly string[], saved: readonly string[]): string[] {
  const present = new Set(defaults);
  const result = [...new Set(saved)].filter((id) => present.has(id));
  const placed = new Set(result);
  defaults.forEach((id, index) => {
    if (placed.has(id)) return;
    const before = defaults.slice(0, index).reverse().find((candidate) => placed.has(candidate));
    result.splice(before === undefined ? 0 : result.indexOf(before) + 1, 0, id);
    placed.add(id);
  });
  return result;
}

/**
 * 把存下的状态对到当前列上:丢掉已不存在的 key、钉住列 / 有筛选值的列的隐藏、非法宽度;宽度夹到上下限。
 * 顺序与隐藏只看顶层列,列宽看叶子列(含列组里的)。
 */
export function resolveColumnState<T>(columns: ColumnsType<T>, state: ColumnState): ColumnState {
  const top = (columns as readonly AnyColumn<T>[]).filter((column) => columnIdOf(column) !== "");
  const movable = top.filter((column) => !isLockedColumn(column)).map((column) => columnIdOf(column));
  const hideable = new Set(top.filter((column) => !isLockedColumn(column) && !hasActiveFilter(column)).map((column) => columnIdOf(column)));
  const leaves = new Map(leafColumnsOf(top).map((column) => [columnIdOf(column), column] as const));
  const widths: Record<string, number> = {};
  for (const [id, width] of Object.entries(state.widths)) {
    const column = leaves.get(id);
    if (column && isWidth(width)) widths[id] = clampWidth(width, resizeFloorOf(column));
  }
  return withMeasured({ order: mergeOrder(movable, state.order), hidden: state.hidden.filter((id) => hideable.has(id)), widths }, state.measured);
}

/** 带上 `measured`(只留 `widths` 里还有的列;没有就不写这一项)。 */
function withMeasured(state: ColumnState, measured: readonly string[] | undefined): ColumnState {
  const { measured: _old, ...rest } = state;
  const kept = (measured ?? []).filter((id) => rest.widths[id] !== undefined);
  return kept.length > 0 ? { ...rest, measured: [...new Set(kept)] } : rest;
}

export function hasUserWidths(state: ColumnState): boolean {
  return Object.keys(state.widths).length > 0;
}

export function isEmptyColumnState(state: ColumnState): boolean {
  return state.order.length === 0 && state.hidden.length === 0 && !hasUserWidths(state);
}

/** 正在拖动的那一列的临时宽度(松手才写进状态)。 */
export interface ColumnWidthDraft {
  id: string;
  width: number;
  /** 拿起时量到的各列实际宽度:拖动中没有用户宽度的列按它画,不会一下缩到下限。 */
  baseline?: Readonly<Record<string, number>>;
}

/**
 * 按内容实测的操作列(`actionsColumn`,没有拖柄):存下的 / 拖动中量到的宽只是第一次拖别的列时顺手记下的屏幕宽,不是用户定的 ——
 * 不用它,列宽回到档位下限,由实测按当前按钮定宽(按钮变短时也能收窄)。宿主给操作列开了 `resizable` 时照常用用户列宽。
 */
function measuredActions<T>(column: MobileColumn<T>): boolean {
  return actionsFitMarkOf(column) !== undefined && !column.resizable;
}

/** 当前生效的列宽:拖动中的临时宽度 → 用户列宽 → 拖动中量到的宽度 → 列自己的数字 `width`(不小于表头需求) → 最小列宽。 */
export function effectiveWidthOf<T>(column: MobileColumn<T>, state: ColumnState, draft: ColumnWidthDraft | null, edge = false): number {
  const id = columnIdOf(column);
  if (draft && draft.id === id) return draft.width;
  if (!measuredActions(column)) {
    const user = state.widths[id];
    if (isWidth(user)) return user;
    const measured = draft?.baseline?.[id];
    if (isWidth(measured)) return Math.round(measured);
  }
  return isWidth(column.width) ? Math.max(column.width, headerMinWidthOf(column, edge)) : minWidthOf(column, edge);
}

/**
 * 首 / 末两个可见叶子列:外侧是表格边距(`--eui-table-edge`),表头需求按边距算(`headerMinWidthOf(column, true)`)。
 * 勾选列由 antd 加,不在列定义里;拖柄列 / 箭头列(已加进最终列时)跳过 —— 它们旁边的数据列在 table.css 里同样拿表格边距。
 */
export function edgeLeavesOf<T>(columns: ColumnsType<T>): ReadonlySet<object> {
  const leaves: object[] = [];
  const walk = (list: readonly AnyColumn<T>[]) => {
    for (const column of list) {
      if (column.hidden || TOOL_COLUMN_KEYS.has(String(column.key))) continue;
      if (column.children) walk(column.children as readonly AnyColumn<T>[]);
      else leaves.push(column);
    }
  };
  walk(columns as readonly AnyColumn<T>[]);
  return new Set(leaves.length > 0 ? [leaves[0] as object, leaves[leaves.length - 1] as object] : []);
}

/** 按缺省顺序排:钉在起始侧的、可排序列(按 `order`)、钉在末尾侧的;没有 id 的列跟在缺省前一列之后。 */
function orderedColumns<T>(columns: readonly AnyColumn<T>[], order: readonly string[]): AnyColumn<T>[] {
  const start = columns.filter((column) => fixedSide(column) === "start");
  const end = columns.filter((column) => fixedSide(column) === "end");
  const middle = columns.filter((column) => fixedSide(column) === null);
  const ids = middle.map((column, index) => columnIdOf(column) || `#${index}`);
  const byId = new Map(middle.map((column, index) => [ids[index] as string, column] as const));
  const sequence = mergeOrder(ids, order);
  return [...start, ...sequence.map((id) => byId.get(id) as AnyColumn<T>), ...end];
}

/** 列组里的每个叶子列都给数字宽度(`tableLayout="fixed"` 下没宽度的列只分到剩下的宽度,会被挤没)。 */
function sizedColumn<T>(column: AnyColumn<T>, layout: LayoutInput): AnyColumn<T> {
  if (column.children) return { ...column, children: (column.children as readonly AnyColumn<T>[]).map((child) => sizedColumn(child, layout)) };
  return { ...column, width: effectiveWidthOf(column, layout.state, layout.draft, layout.edges.has(column)) };
}

interface LayoutInput {
  state: ColumnState;
  draft: ColumnWidthDraft | null;
  edges: ReadonlySet<object>;
}

/** 缺省布局下保底表头宽度:显式 `width` 小于表头需求时抬到表头需求;无 `width` 的列补上 `minWidth`,防止 `table-layout: auto` 把表头压截断。 */
function headerFittedColumn<T>(column: AnyColumn<T>, edges: ReadonlySet<object>): AnyColumn<T> {
  if (column.children) {
    const children = (column.children as readonly AnyColumn<T>[]).map((child) => headerFittedColumn(child, edges));
    return children.every((child, index) => child === column.children?.[index]) ? column : { ...column, children };
  }
  const edge = edges.has(column);
  const need = headerMinWidthOf(column, edge);
  if (isWidth(column.width)) return need > column.width ? { ...column, width: need } : column;
  if (need > DEFAULT_MIN_COLUMN_WIDTH && (!isWidth(column.minWidth) || column.minWidth < need)) {
    return { ...column, minWidth: Math.max(minWidthOf(column, edge), need) };
  }
  return column;
}

/**
 * 列状态落到列定义上:排序、隐藏(antd 的 `hidden`,手机卡片同样跳过)、列宽。
 * 有用户列宽(或正在拖、或固定列溢出切到定宽横向滚动)时,每个叶子列(含列组里的)都给数字宽度;
 * 缺省自动布局下也保证列宽 / 最小列宽容得下表头标题与图标槽。
 */
export function applyColumnState<T>(
  columns: ColumnsType<T>,
  state: ColumnState,
  draft: ColumnWidthDraft | null = null,
  overflow = false,
): ColumnsType<T> {
  const resolved = resolveColumnState(columns, state);
  const hidden = new Set(resolved.hidden);
  const sized = hasUserWidths(resolved) || draft !== null || overflow;
  const ordered = orderedColumns(columns as readonly AnyColumn<T>[], resolved.order);
  const edges = edgeLeavesOf(ordered.filter((column) => !hidden.has(columnIdOf(column))) as ColumnsType<T>);
  return ordered.map((column) => {
    const hide = hidden.has(columnIdOf(column));
    const next = sized ? sizedColumn(column, { state: resolved, draft, edges }) : headerFittedColumn(column, edges);
    return hide ? { ...next, hidden: true } : next;
  });
}

/** 改一列宽度后的新状态。`baseline` = 拖之前量到的各列实际宽度,第一次改宽时一并记下(布局从此确定)。 */
export function withColumnWidth(state: ColumnState, id: string, width: number, baseline: Readonly<Record<string, number>> = {}): ColumnState {
  const filled: Record<string, number> = {};
  for (const [key, value] of Object.entries(baseline)) if (isWidth(value) && state.widths[key] === undefined && key !== id) filled[key] = Math.round(value);
  const widths = { ...filled, ...state.widths, [id]: Math.min(MAX_COLUMN_WIDTH, Math.round(width)) };
  const measured = [...(state.measured ?? []), ...Object.keys(filled)].filter((key) => key !== id);
  return withMeasured({ ...state, widths }, measured);
}

/**
 * 去掉一列的用户列宽(双击拖柄):这一列回到列定义的宽度。剩下的列宽若都是第一次拖宽时量到补进来的(`measured`),
 * 一并清掉 —— 整张表回到缺省(自动)布局,撑满容器、`fit` / `grow` 照常。
 */
export function withoutColumnWidth(state: ColumnState, id: string): ColumnState {
  if (state.widths[id] === undefined) return state;
  const widths = { ...state.widths };
  delete widths[id];
  const measured = new Set(state.measured ?? []);
  const userLeft = Object.keys(widths).some((key) => !measured.has(key));
  return userLeft ? withMeasured({ ...state, widths }, state.measured) : withMeasured({ ...state, widths: {} }, undefined);
}

/** 当前表格认识的列 id:顶层(顺序 / 隐藏)与叶子(列宽)。 */
function knownIdsOf<T>(columns: ColumnsType<T>): { top: Set<string>; leaves: Set<string> } {
  const top = (columns as readonly AnyColumn<T>[]).filter((column) => columnIdOf(column) !== "");
  return { top: new Set(top.map((column) => columnIdOf(column))), leaves: new Set(leafColumnsOf(top).map((column) => columnIdOf(column))) };
}

/** 合并顺序的底:上次的顺序里外来列 + `next` 里有的列(按上次的位置),再接上 `next` 新出现的列。 */
function orderBase(previous: readonly string[], next: readonly string[], known: ReadonlySet<string>): string[] {
  const inNext = new Set(next);
  const base = previous.filter((id) => !known.has(id) || inNext.has(id));
  const placed = new Set(base);
  return [...base, ...next.filter((id) => !placed.has(id))];
}

/**
 * 写回前把 `previous`(上次读到 / 存下的原样状态)里**本表不认识**的列的条目并回 `next`:多张表共用一个键(或列随版本 / 权限不同)时,
 * 一张表的改动不删掉另一张表的列宽、顺序、隐藏。重置(空状态)同样只清本表的列。顺序里的外来列保持在原来的前一个邻居之后。
 * `keepWidths = false`:外来列宽不并回(`useColumnSettings` 重置时用 —— 它的列不含表格 `actions` 生成的操作列,并回会留下操作列宽)。
 */
export function withForeignEntries<T>(next: ColumnState, previous: ColumnState, columns: ColumnsType<T>, keepWidths = true): ColumnState {
  const known = knownIdsOf(columns);
  const foreignWidths = keepWidths ? Object.entries(previous.widths).filter(([id]) => !known.leaves.has(id)) : [];
  const foreignHidden = previous.hidden.filter((id) => !known.top.has(id));
  const foreignOrder = previous.order.filter((id) => !known.top.has(id));
  if (foreignWidths.length === 0 && foreignHidden.length === 0 && foreignOrder.length === 0) return next;
  const widths = { ...Object.fromEntries(foreignWidths), ...next.widths };
  const order = foreignOrder.length > 0 ? mergeOrder(orderBase(previous.order, next.order, known.top), next.order) : [...next.order];
  const measured = [...(next.measured ?? []), ...(previous.measured ?? []).filter((id) => !known.leaves.has(id))];
  return withMeasured({ ...next, order, hidden: [...new Set([...next.hidden, ...foreignHidden])], widths }, measured);
}

/** 按列逐项比 `base` → `next` 的改动落到 `latest` 上(没改的项沿用 `latest`)。 */
function rebasedWidths(next: ColumnState, base: ColumnState, latest: ColumnState): Record<string, number> {
  const widths: Record<string, number> = { ...latest.widths };
  for (const id of new Set([...Object.keys(next.widths), ...Object.keys(base.widths)])) {
    const value = next.widths[id];
    if (value === base.widths[id]) continue;
    if (value === undefined) delete widths[id];
    else widths[id] = value;
  }
  return widths;
}

function rebasedSet(next: readonly string[], base: readonly string[], latest: readonly string[]): string[] {
  const result = new Set(latest);
  const before = new Set(base);
  const after = new Set(next);
  for (const id of before) if (!after.has(id)) result.delete(id);
  for (const id of after) if (!before.has(id)) result.add(id);
  return [...result];
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

/**
 * 写回前的合并(`held` = 本表持有的原样状态,`base` = 它按本表的列对好之后):存储此刻的值 `latest` 与 `held` 相同时照常写 `next`;
 * 不同(共用一个键的其他表写过、本表还没收到通知)时,本表的改动(`base` → `next`)逐项落到存储里此刻的值 `latest` 上,
 * 共用一个键的其他表刚写的列宽 / 隐藏不被覆盖(即使本表还没收到通知);顺序整体改过才用本表的。
 * 再按 `withForeignEntries` 把本表不认识的列并回。
 */
export function rebaseColumnState<T>(next: ColumnState, base: ColumnState, latest: ColumnState, columns: ColumnsType<T>, held: ColumnState): ColumnState {
  // 存储与本表持有的一致(没有别的表在这期间写过):照常写本表的结果。
  if (latest === held || JSON.stringify(latest) === JSON.stringify(held)) return withForeignEntries(next, latest, columns);
  const order = sameList(next.order, base.order) ? latest.order : next.order;
  const widths = rebasedWidths(next, base, latest);
  const measured = rebasedSet(next.measured ?? [], base.measured ?? [], latest.measured ?? []);
  const merged = withMeasured({ order: [...order], hidden: rebasedSet(next.hidden, base.hidden, latest.hidden), widths }, measured);
  return withForeignEntries(merged, latest, columns);
}

export function isColumnState(value: unknown): value is ColumnState {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  const strings = (list: unknown) => Array.isArray(list) && list.every((entry) => typeof entry === "string");
  const measured = item.measured === undefined || strings(item.measured);
  return strings(item.order) && strings(item.hidden) && Boolean(item.widths) && typeof item.widths === "object" && measured;
}

/** localStorage 读写;任何异常都当作没有存过 / 静默失败(本次会话内仍可用)。 */
export const localColumnStateStorage = {
  load(key: string): ColumnState | null {
    try {
      const raw = globalThis.localStorage?.getItem(key);
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      return isColumnState(parsed) ? parsed : null;
    } catch {
      return null;
    }
  },
  save(key: string, state: ColumnState): void {
    try {
      if (isEmptyColumnState(state)) globalThis.localStorage?.removeItem(key);
      else globalThis.localStorage?.setItem(key, JSON.stringify(state));
    } catch {
      // 写入失败不打断页面。
    }
  },
};

/** 存储键前缀;宿主给的 `storageKey`(可带账号)接在后面。 */
export function columnStateStorageKey(storageKey: string): string {
  return `easy-ui:table-columns:${storageKey}`;
}

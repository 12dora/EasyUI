"use client";

/**
 * 列状态接线(`DataTable` / `ClientTable` / `DataTableShell` 共用):列状态 → 列定义(顺序、隐藏、列宽、
 * 表头拖柄)、`components.header.cell`、横向滚动与 `tableLayout`(`table-scroll.ts`)、列设置按钮(开了 `columnSettings` 才加载,见 `column-settings-lazy.tsx`)。
 *
 * 没有 `resizable` 列、列状态为空时原样返回宿主的列(身份不变,antd 表头筛选浮层不会被重置)。
 */

import type { TableProps } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";

import type { UiLocale } from "../label-locale";
import { useElementSize } from "../primitives/use-element-size";
import { useDefaultLabels } from "../use-default-labels";
import { hasResizableColumn, resizableComponents, withResizableDefault, withResizeHeaders } from "./column-resize";
import { LazyColumnSettings } from "./column-settings-lazy";
import { COLUMN_SETTINGS_LABEL_CATALOG, type ColumnSettingsLabels } from "./column-settings-labels";
import { CLAMP_FIT_MARK, actionsFitMarkOf, withFitCellAttr } from "./cell-controls";
import { applyColumnState, columnIdOf, edgeLeavesOf, hasUserWidths, isEmptyColumnState, minWidthOf, resizeFloorOf, resolveColumnState, rebaseColumnState, withColumnWidth, withoutColumnWidth, type ColumnState, type ColumnWidthDraft } from "./column-state";
import { EXPAND_COLUMN_WIDTH } from "./data-table-expand-column";
import { cellChromeOf, cellContentWidth, hasLayout, headerMinWidthOf } from "./node-text";
import { applyActionTracks, blockWidthOf, outgrowsTracks, readActionTracks, type ActionTracks } from "./row-actions-grid";
import { hasFlexibleColumn, tableScrollOf, type TableScroll } from "./table-scroll";
import type { ColumnSettingsHandle } from "./use-column-settings";
import { useTableColumnDefaults } from "./table-column-defaults";
import { useColumnState, type TableColumnStateProps } from "./use-column-state";
import { SORT_COLUMN_WIDTH } from "./table-sortable";
import type { MobileColumn } from "./table-columns";
import {
  SCROLL_FLOOR,
  baseWidthOfSpec,
  selectionWidthOf,
  settleFitWidths,
  specFits,
  specsWeighted,
  weightedSizesOfSpecs,
  type ColumnSizes,
  type FitSpec,
  type FitWidths,
  type GrowSpace,
  type WidthColumn,
} from "./width-budget";

type TableComponents<T> = TableProps<T>["components"];
type Scroll = TableProps<object>["scroll"];

/** 表格上的列设置 / 列宽属性(三张表格同一套)。 */
export interface TableColumnLayoutProps extends TableColumnStateProps {
  /**
   * `true`:表格上方右侧显示「列设置」按钮(`${testId}-column-settings`):显隐、顺序、重置;手机卡片形态同样显示,
   * 隐藏的列卡片里也不出现。缺省 `false`。
   * 列表页把按钮放进筛选行(FilterBar `trailing` 最后)时传 `useColumnSettings()` 的返回值:列状态取它的,
   * 表格上方不再画工具条(此时表格自己的 `columnState` / `onColumnStateChange` / `columnStorageKey` 不用,交给钩子)。
   *
   * 有用户列宽时表格改定宽布局:宿主 `scroll.x` 被替换为列宽之和(`scroll.y` 等其余字段保留),
   * 表格不再撑满容器(列宽之和不足时右侧留白)。
   */
  columnSettings?: boolean | ColumnSettingsHandle;
  /**
   * 列宽由列定义声明:`tableLayout="fixed"`,`scroll.x` = 列宽之和(没有数字 `width` 的弹性列按 `minWidth` 计),不再按内容撑宽。
   * 列都是数字 `width` 时表格按列宽之和画(同用户列宽);有弹性列时撑满容器、弹性列平分余量,下限之和超出容器才横向滚动。
   * `EditableTable` 在每列都有 `width` / `kind` 时自动打开;缺省 `false`(`max-content`)。
   */
  fixedLayout?: boolean;
  /**
   * 整表的列宽拖柄:缺省跟随 `TableColumnDefaultsProvider` 的 `resizable`(没挂为关,只有列写了 `resizable` 的有拖柄);
   * `true` = 每个叶子数据列都可拖宽(列写 `resizable: false` 的除外);`false` = 整表没有拖柄(含列写了 `resizable` 的),
   * 用于几何要对齐的表(如左右并排、按行对齐的两张表)。
   */
  resizableColumns?: boolean;
}

/** 外置列设置时表格的列状态来源:钩子的 state / setState(受控);否则表格自己的属性。 */
function columnStateSource(options: TableColumnLayoutProps): TableColumnStateProps {
  const handle = options.columnSettings;
  return typeof handle === "object" ? { columnState: handle.state, onColumnStateChange: handle.setState } : options;
}


/**
 * 列 `fit` / `grow`(`ClientTable` / `DataTable` 传;`DataTableShell` 不传 = 不支持):量容器宽与 `fit` 列当前渲染出的单元格,按权重定宽
 * (`column-state` 的 `listFittedColumns`)。在列状态落到列上之后算:用户隐藏的列不计;有用户列宽(拖过、正在拖)时不算(宽度是用户定的)。
 */
export interface ColumnFitInput {
  /** 表格根节点(`data-part="table-root"`):量它的宽,在它里面找带 `FIT_CELL_ATTR` 的格。 */
  rootRef: RefObject<HTMLElement | null>;
  /** 数据列 `fit` / `grow` 的开关:表格形态(手机卡片没有表格,不量、不算宽)。有用户列宽时数据列不再按内容定宽。 */
  active: boolean;
  /**
   * 操作列(`actionsColumn`)实测的开关,缺省同 `active`。与数据列分开:有用户列宽 / 定宽布局时操作列照样实测,
   * 宽度取 `max(档位下限, 实测)`(拖别的列时记下的操作列宽不沿用,见 `column-state` 的 `effectiveWidthOf`)。只量操作列、不支持数据列 `fit` 的表格(`DataTableShell` / `DensityTable`)传 `active: false, actionsActive: true`。
   */
  actionsActive?: boolean;
  /** 列定义之外表格注入的列宽(`listReservedWidth`)。 */
  reserved: number;
  /** 换了就重量(按身份比):行数组、页码、排序、行高档位 / 单元格边距等任何会改变表体内容或字号边距的值。 */
  triggers: readonly unknown[];
}

export interface ColumnLayoutOptions<T> extends TableColumnLayoutProps {
  columns: ColumnsType<T>;
  /** 列 `fit` / `grow` 的接线;不给 = 不按内容定宽(列上的 `fit` / `grow` 不生效)。 */
  fit?: ColumnFitInput;
  /** 拖柄 `${testId}-col-resize-<key>`、工具条 `${testId}-toolbar`、按钮 `${testId}-column-settings`;不给就不挂 testId。 */
  testId: string | undefined;
  labels?: Partial<ColumnSettingsLabels>;
  locale?: UiLocale;
  /** 表格是虚拟表(显式或自动):不按 Provider / `resizableColumns` 加拖柄(虚拟表与拖宽不兼容,见 `table-scroll`)。 */
  virtual?: boolean;
}

export interface ColumnLayout<T> {
  columns: ColumnsType<T>;
  /**
   * 有用户列宽或正在拖,或列宽全部由列定义给出(`fixedLayout`、无弹性列):`tableLayout="fixed"` + 数字 `scroll.x`,表格不撑满容器。
   * 表格根节点的类名要带上它:`tableRootClassName(scrollShadow, sized)`。
   */
  sized: boolean;
  /** 补上带拖柄的表头单元格(没有 `resizable` 列时原样返回)。 */
  components: (components: TableComponents<T>) => TableComponents<T>;
  /** 横向滚动与列布局;`columns` = 交给 antd 的最终列;`virtualHeight` = 虚拟滚动的表体高度(`useTableVirtual`);`overflow` = 列宽超出容器。 */
  scrollOf: (scroll: Scroll, columns: readonly WidthColumn[] | undefined, selection: number, virtualHeight?: number, overflow?: boolean) => TableScroll;
  /** 列设置按钮所在的工具条(没开 `columnSettings` 时为 `null`)。 */
  toolbar: ReactNode;
  /** 列状态为空(没有存下的顺序 / 隐藏 / 列宽,也没在拖)。 */
  empty: boolean;
}

/**
 * 整表拖柄开关落到列上:`resizableColumns` → Provider 的 `resizable`;虚拟表去掉全部拖柄。
 * 没有要改的列时原样返回(身份不变)。
 */
function useResizableDefault<T>(columns: ColumnsType<T>, own: boolean | undefined, virtual: boolean): ColumnsType<T> {
  const defaults = useTableColumnDefaults();
  // 虚拟表一律不要拖柄(含列自己写了 `resizable` 的):虚拟表不用存下的列宽,拖了也不生效。
  const mode = own === false || virtual ? false : (own ?? (defaults.resizable === true ? true : undefined));
  return useMemo(() => (mode === undefined ? columns : withResizableDefault(columns, mode)), [columns, mode]);
}

/** 去掉列宽(虚拟表显示用)。 */
function withoutWidths(state: ColumnState): ColumnState {
  return { order: state.order, hidden: state.hidden, widths: {} };
}

export function useColumnLayout<T>(options: ColumnLayoutOptions<T>): ColumnLayout<T> {
  const { testId } = options;
  const labels = useDefaultLabels(COLUMN_SETTINGS_LABEL_CATALOG, options.labels, options.locale);
  const columns = useResizableDefault(options.columns, options.resizableColumns, options.virtual === true);
  const { state, setState: writeState, latest } = useColumnState({ ...columnStateSource(options), testId });
  const [draft, setDraft] = useState<ColumnWidthDraft | null>(null);
  const resizable = hasResizableColumn(columns);
  const resolved = useMemo(() => resolveColumnState(columns, state), [columns, state]);
  // 写回时把本表的改动落到存储里此刻的值上(多张表共用一个键时互不覆盖、互不删除)。
  const setState = useCallback((next: ColumnState) => writeState(rebaseColumnState(next, resolved, latest(), columns, state)), [writeState, resolved, latest, columns, state]);
  // 虚拟表不用存下的列宽(rc-table 虚拟表会按比例拉宽列,表头表体对不齐);列宽仍留在状态里,不虚拟时照用。
  const shown = useMemo(() => (options.virtual === true && hasUserWidths(resolved) ? withoutWidths(resolved) : resolved), [options.virtual, resolved]);
  const commit = useCallback(
    (id: string, width: number, baseline: Readonly<Record<string, number>>) => {
      setDraft(null);
      setState(withColumnWidth(resolved, id, width, baseline));
    },
    [resolved, setState],
  );
  // 双击拖柄:这一列回到列定义的宽度(没有用户列宽时不动)。
  const resetWidth = useCallback(
    (id: string) => {
      if (resolved.widths[id] !== undefined) setState(withoutColumnWidth(resolved, id));
    },
    [resolved, setState],
  );
  const label = labels.resizeColumn;
  // 拖动中的宽度不进这里(直接写 DOM,见 column-resize.tsx);`draft` 只在还没有用户列宽、拿起那一下置一次。
  const userSized = hasUserWidths(shown) || draft !== null;
  const applied = useMemo(() => applyColumnState(columns, shown, draft), [columns, shown, draft]);
  // 列 `fit` / `grow`:用户隐藏的列已标 `hidden`(不计);有用户列宽时不算。
  const { columns: fittedColumns, fixed } = useListFit(options.fit, applied, { userSized, fixedLayout: options.fixedLayout });
  // 弹性列按可见列判断(隐藏的弹性列不让表格撑满容器)。
  const sized = userSized || (fixed && !hasFlexibleColumn(fittedColumns as readonly WidthColumn[]));
  const laidOut = useMemo(
    () => (resizable || userSized ? withResizeHeaders(fittedColumns, { state: shown, sized, draft, label, hint: labels.resizeHint, testId, onDraft: setDraft, onCommit: commit, onReset: resetWidth }) : fittedColumns),
    [fittedColumns, shown, sized, draft, userSized, resizable, label, labels.resizeHint, testId, commit, resetWidth],
  );
  const components = useCallback(
    (base: TableComponents<T>) => (resizable || userSized ? resizableComponents(base) : base),
    [resizable, userSized],
  );
  const scrollOf = useCallback(
    (scroll: Scroll, finalColumns: readonly WidthColumn[] | undefined, selection: number, virtualHeight?: number, overflow = false) =>
      tableScrollOf({ scroll, columns: finalColumns, selection, sized, fixedLayout: fixed, virtualHeight, overflow }),
    [sized, fixed],
  );
  const toolbar = options.columnSettings === true ? (
    <div className="mb-2 flex justify-end" data-test-id={testId ? `${testId}-toolbar` : undefined}>
      <LazyColumnSettings columns={columns as ColumnsType<object>} value={resolved} onChange={setState} labels={labels} locale={options.locale} testId={testId ? `${testId}-column-settings` : undefined} />
    </div>
  ) : null;
  return { columns: laidOut, sized, components, scrollOf, toolbar, empty: isEmptyColumnState(state) && draft === null };
}

/* ---------- 列表表格的按内容定宽(列 `fit`)与按权重分余量(列 `grow`)---------- */
/*
 * 纯计算与 `EditableTable` 共用(`width-budget` 的 `weightedSizesOfSpecs`);这里把 `MobileColumn` 换算成 `FitSpec`,再把算出的宽落回列上。
 * 在列状态落到列上之后跑(下面的 `useColumnLayout`):用户隐藏的列不计、顺序按列设置;有用户列宽时不走这里(宽度是用户定的)。
 *
 * 与 `EditableTable` 的差别(列表表格不改变没写 `fit` / `grow` 的页面):
 * - 缺省权重一律 0(只有写了 `grow > 0` 的列分余量);没有可伸展列时余量留在表格右侧;
 * - 没写 `width` / `fit` 的列基础宽 = 列的最小宽(`minWidthOf`:预设宽 / `minWidth` / 64px,不小于表头);
 * - 数字 `width` 的列写了 `grow > 0` 照样分余量(数字宽当基础宽,如 `actionsColumn(col, { grow: 1 })`、金额预设列);
 *   没写 `grow` 的数字宽列不伸展,`fit` 被数字宽压过(不量);
 * - 按真实容量判断放不放得下;放不下时省略的 `fit` 列(`withEllipsis(col, { fit })`)先往下限收窄,再不够才横向滚动;
 * - 最后一个可伸展列不写 `width`(定宽布局把剩余宽度全给它,表格正好撑满),也不改它的 `minWidth`(拖宽的下限照旧)。
 */

/** `fit` 列的单元格属性:实测按它认格(antd 的格不带列 key;普通表是 `<td>`,虚拟表是 `<div>`)。 */
export const FIT_CELL_ATTR = "data-fit-col";

type AnyColumn<T> = MobileColumn<T> & { children?: ColumnsType<T> };

function numericWidth(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}

function fitLeavesOf<T>(columns: ColumnsType<T>): AnyColumn<T>[] {
  const leaves: AnyColumn<T>[] = [];
  const walk = (list: readonly AnyColumn<T>[]) => {
    for (const column of list) {
      if (column.hidden === true) continue;
      if (Array.isArray(column.children) && column.children.length > 0) walk(column.children as readonly AnyColumn<T>[]);
      else leaves.push(column);
    }
  };
  walk(columns as readonly AnyColumn<T>[]);
  return leaves;
}

/** 写了 `grow > 0` 的数字宽列:数字宽是基础宽(列宽预设、`actionsColumn` 的档位),照样分余量。 */
function growsFromWidth<T>(column: AnyColumn<T>): boolean {
  return (column.grow ?? 0) > 0 && numericWidth(column.width) !== undefined;
}

/** 这一列按内容定宽:写了 `fit`、没写数字 `width`、有列 key(`key` / `dataIndex`,实测按它认格)。 */
function fitsLeaf<T>(column: AnyColumn<T>): boolean {
  return specFits({ fit: column.fit, width: numericWidth(column.width) }) && columnIdOf(column) !== "";
}

/** 操作列实测宽度：取 `max(下限, 表头所需, 实测内容 + 格边距)`；只有显式传入 `max` 时才封顶。 */
export function actionsFitWidth(floor: number, header: number, max: number | undefined, measured: number | undefined): number {
  const min = Math.ceil(Math.max(floor, header));
  const cap = max !== undefined ? Math.max(Math.ceil(max), min) : Number.POSITIVE_INFINITY;
  if (measured === undefined) return min;
  return Math.min(cap, Math.max(min, Math.ceil(measured)));
}

/** 这一列是带实测标记的操作列（`actionsColumn` 生成）且有列 key。 */
function actionsFitsLeaf<T>(column: AnyColumn<T>): boolean {
  return actionsFitMarkOf(column) !== undefined && columnIdOf(column) !== "";
}

/** 要实测的操作列 key。 */
export function listActionsFitKeys<T>(columns: ColumnsType<T>): string[] {
  return fitLeavesOf(columns).filter(actionsFitsLeaf).map(columnIdOf);
}

function fitSpecOf<T>(column: AnyColumn<T>, edge: boolean, fits: FitWidths): FitSpec {
  const growing = growsFromWidth(column);
  const actionsMark = actionsFitMarkOf(column);
  const header = headerMinWidthOf(column, edge);
  const key = columnIdOf(column);
  const width = actionsMark && key ? actionsFitWidth(actionsMark.floor, header, actionsMark.max, fits[key]) : numericWidth(column.width);
  return {
    key,
    width: growing ? undefined : width,
    fit: fitsLeaf(column) ? column.fit : undefined,
    grow: column.grow,
    header,
    floor: resizeFloorOf(column),
    base: growing ? (width ?? 0) : minWidthOf(column, edge),
    defaultGrow: 0,
    shrinkable: (column as { [CLAMP_FIT_MARK]?: true })[CLAMP_FIT_MARK] === true,
  };
}

/** 表格按权重定宽:任一(可见)叶子列写了 `fit`(没写数字 `width`)或 `grow`。 */
export function isListWeighted<T>(columns: ColumnsType<T>): boolean {
  return specsWeighted(fitLeavesOf(columns).map((column) => ({ fit: fitsLeaf(column) ? column.fit : undefined, width: numericWidth(column.width), grow: column.grow })));
}

/** 要实测的 `fit` 列的 key。 */
export function listFitKeys<T>(columns: ColumnsType<T>): string[] {
  return fitLeavesOf(columns).filter(fitsLeaf).map(columnIdOf);
}

const NO_SIZE: ColumnSizes = { width: undefined, minWidth: undefined };

/** 落宽:写 `width`;不写宽的可伸展列把基础宽记在 `SCROLL_FLOOR`(列宽之和照计,`minWidth` 不动)。 */
function sizedLeaf<T>(column: AnyColumn<T>, size: ColumnSizes, base: number): AnyColumn<T> {
  const next = { ...column, width: size.width } as AnyColumn<T> & { [SCROLL_FLOOR]?: number };
  if (size.width === undefined) next[SCROLL_FLOOR] = base;
  else delete next[SCROLL_FLOOR];
  return fitsLeaf(column) || actionsFitsLeaf(column) ? (withFitCellAttr(next, FIT_CELL_ATTR, columnIdOf(column)) as AnyColumn<T>) : next;
}

/**
 * 非权重表（无数据列 `fit` / `grow`）或有用户列宽 / 定宽布局时：只给操作列挂测量标记并写入实测宽，其余列原样不动。
 * 宽度 = `max(列上现有的数字宽, 实测规则)`:现有宽是档位下限(宿主给操作列开了 `resizable` 时是用户列宽);拖别的列时记下的操作列宽不沿用(`effectiveWidthOf`),按钮变短时列也收窄。
 */
export function listActionsFittedColumns<T>(columns: ColumnsType<T>, fits: FitWidths): ColumnsType<T> {
  if (listActionsFitKeys(columns).length === 0) return columns;
  const edges = edgeLeavesOf(columns);
  const apply = (list: readonly AnyColumn<T>[]): AnyColumn<T>[] =>
    list.map((column) => {
      if (column.hidden === true) return column;
      if (Array.isArray(column.children) && column.children.length > 0) {
        return { ...column, children: apply(column.children as readonly AnyColumn<T>[]) as ColumnsType<T> } as AnyColumn<T>;
      }
      const mark = actionsFitMarkOf(column);
      const key = columnIdOf(column);
      if (!mark || !key) return column;
      const fitted = actionsFitWidth(mark.floor, headerMinWidthOf(column, edges.has(column)), mark.max, fits[key]);
      const width = Math.max(numericWidth(column.width) ?? 0, fitted);
      return withFitCellAttr({ ...column, width }, FIT_CELL_ATTR, key) as AnyColumn<T>;
    });
  return apply(columns as readonly AnyColumn<T>[]) as ColumnsType<T>;
}

/**
 * 按权重算好各可见叶子列的宽并落回列上(列组结构、隐藏列不变):写 `width`(最后一个可伸展列不写);`minWidth` 不动。
 * `fit` 列与操作列的格带上 `FIT_CELL_ATTR`。表格没写 `fit` / `grow` 时原样返回。
 */
export function listFittedColumns<T>(columns: ColumnsType<T>, fits: FitWidths, space: GrowSpace): ColumnsType<T> {
  if (!isListWeighted(columns)) return columns;
  const leaves = fitLeavesOf(columns);
  const edges = edgeLeavesOf(columns);
  const specs = leaves.map((column) => fitSpecOf(column, edges.has(column), fits));
  const sizes = weightedSizesOfSpecs(specs, fits, space, { shrink: true });
  const byLeaf = new Map(leaves.map((leaf, index) => [leaf as object, { size: sizes[index] ?? NO_SIZE, base: baseWidthOfSpec(specs[index] as FitSpec, fits) }]));
  const apply = (list: readonly AnyColumn<T>[]): AnyColumn<T>[] =>
    list.map((column) => {
      if (Array.isArray(column.children) && column.children.length > 0) return { ...column, children: apply(column.children as readonly AnyColumn<T>[]) as ColumnsType<T> } as AnyColumn<T>;
      const entry = byLeaf.get(column);
      return entry ? sizedLeaf(column, entry.size, entry.base) : column;
    });
  return apply(columns as readonly AnyColumn<T>[]) as ColumnsType<T>;
}

/* ---------- 列 `fit` / `grow`:实测与接线 ---------- */

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

const NO_WIDTHS: FitWidths = {};
const NO_REF: RefObject<HTMLElement | null> = { current: null };
const NO_TRIGGERS: readonly unknown[] = [];

/**
 * 量的时候根节点加这个类(`table.css`):带 `FIT_CELL_ATTR` 的格与其中各层一律不折行、左对齐 ——
 * 宿主子元素写了 `white-space: normal` / 右对齐也不影响量值(折了行的跨度≈当前列宽,列就永远长不宽)。
 */
export const FIT_MEASURING_CLASS = "eui-fit-measuring";

/** 本表(不含展开行里的嵌套表)带 `FIT_CELL_ATTR` 的格(普通表 `<td>`、虚拟表 `<div>`),按列 key 分组。 */
function fitCellsOf(root: HTMLElement, keys: ReadonlySet<string>): Map<string, HTMLElement[]> {
  const groups = new Map<string, HTMLElement[]>();
  for (const cell of root.querySelectorAll<HTMLElement>(`[${FIT_CELL_ATTR}]`)) {
    if (cell.closest("[data-part='table-root']") !== root) continue;
    const key = cell.getAttribute(FIT_CELL_ATTR);
    if (key === null || !keys.has(key)) continue;
    const list = groups.get(key);
    if (list) list.push(cell);
    else groups.set(key, [cell]);
  }
  return groups;
}

/**
 * `fit` 列的内容宽(px,未夹上下限);这一列当前没有带字的格时不给。
 * 先给根节点加 `FIT_MEASURING_CLASS`(一次写),再一起读各格(`cellContentWidth`:前导箭头 / 缩进 / 图标 + 文字跨度 + 包装与格的内边距、边框),
 * 最后去掉:一次重排。操作格同一趟量出对齐用的各列宽(`row-actions-grid.ts`),列宽至少放得下整块动作;各列宽在读完之后写。
 * `keep`:动作各列只加宽不收窄(虚拟表滚进来的行)。
 */
export function measureListFitColumns(root: HTMLElement, keys: readonly string[], keep = false): FitWidths {
  const groups = fitCellsOf(root, new Set(keys));
  // 没有格(空表、加载中):不动根节点的类(省一次样式失效)。
  if (groups.size === 0) return {};
  root.classList.add(FIT_MEASURING_CLASS);
  const widths: Record<string, number> = {};
  const isActions = (cell: HTMLElement) => cell.getAttribute("data-cell") === "actions";
  let tracks: ActionTracks = [];
  try {
    tracks = readActionTracks(root, [...groups.values()].flat().filter(isActions), keep);
    const block = blockWidthOf(tracks);
    for (const [key, cells] of groups) {
      const actions = block > 0 ? cells.find(isActions) : undefined;
      const widest = Math.max(actions ? block + cellChromeOf(actions) : 0, ...cells.map(cellContentWidth));
      if (widest > 0) widths[key] = Math.ceil(widest);
    }
  } finally {
    root.classList.remove(FIT_MEASURING_CLASS);
  }
  applyActionTracks(root, tracks);
  return widths;
}

/** 字体加载完成时调 `measure`(文字宽变了);挂上监听时字体还在加载就等 `fonts.ready`(首次加载不漏)。 */
function useFontsMeasure(measure: () => void, enabled: boolean): void {
  useEffect(() => {
    const fonts = typeof document === "undefined" ? undefined : document.fonts;
    if (!enabled || !fonts || typeof fonts.addEventListener !== "function") return;
    let cancelled = false;
    const onDone = () => {
      if (!cancelled) measure();
    };
    fonts.addEventListener("loadingdone", onDone);
    if (fonts.status === "loading") void fonts.ready.then(onDone);
    return () => {
      cancelled = true;
      fonts.removeEventListener("loadingdone", onDone);
    };
  }, [measure, enabled]);
}

const ROOT = "[data-part='table-root']";
const isElement = (node: Node): node is Element => node instanceof Element;

/** 这条记录要不要重量:本表数据行(`tr[data-row-key]`;明细行、量宽行不算)增删,或本表操作格里的动作变了。嵌套表的不算。 */
function touchesFit(record: MutationRecord, root: HTMLElement): boolean {
  const target = isElement(record.target) ? record.target : record.target.parentElement;
  if (!target || target.closest(ROOT) !== root) return false;
  if (target.closest("[data-cell='actions']")) return true;
  const isRow = (node: Node) => isElement(node) && node.matches("tr[data-row-key]");
  return [...record.addedNodes, ...record.removedNodes].some(isRow);
}

/** 虚拟表体里新渲染的节点(滚进视口的行、变了的动作)所在的元素。 */
function renderedElements(records: readonly MutationRecord[]): Element[] {
  return records.flatMap((record) => {
    const cell = (isElement(record.target) ? record.target : record.target.parentElement)?.closest("[data-cell='actions']");
    return cell ? [cell] : Array.from(record.addedNodes).filter(isElement);
  });
}

interface BodyWatch {
  rootRef: RefObject<HTMLElement | null>;
  measure: (keep?: boolean) => void;
  enabled: boolean;
  /** 有操作列:另看操作格里的动作增删与文字变化。 */
  actions: boolean;
}

/**
 * 表体增删数据行(展开树形子行、antd 本地筛选)与操作格里的动作变化时调 `measure`:每表一个观察器,只在有操作列时才看格内,
 * 其余格与明细行(`expandedRowRender`)的变化不量;量值没变不重渲染。
 * 返回观察器:布局阶段量完后取走同一次提交的记录(`takeRecords`),不在下一个微任务里再量一遍。
 * 虚拟表体(没有 `<tbody>`)只看操作列:滚进来的行有动作放不进当前各列时才量,且只加宽 —— 滚动时列不来回变;数据列滚动时不重量(见文档)。
 */
function useBodyRowsMeasure({ rootRef, measure, enabled, actions }: BodyWatch): RefObject<MutationObserver | null> {
  const observerRef = useRef<MutationObserver | null>(null);
  useEffect(() => {
    const root = rootRef.current;
    if (!enabled || !root || typeof MutationObserver === "undefined") return;
    const ownBodies = (selector: string) => Array.from(root.querySelectorAll<HTMLElement>(selector)).filter((body) => body.closest(ROOT) === root);
    const rows = ownBodies("tbody");
    const virtual = actions ? ownBodies(".ant-table-tbody-virtual") : [];
    if (rows.length + virtual.length === 0) return;
    const observer = new MutationObserver((records) => {
      if (virtual.length > 0) {
        if (outgrowsTracks(root, renderedElements(records))) measure(true);
      } else if (records.some((record) => touchesFit(record, root))) measure();
    });
    for (const body of [...rows, ...virtual]) observer.observe(body, { childList: true, subtree: actions, characterData: actions });
    observerRef.current = observer;
    return () => {
      observer.disconnect();
      if (observerRef.current === observer) observerRef.current = null;
    };
  }, [rootRef, measure, enabled, actions]);
  return observerRef;
}

/** 只加宽:量值与当前宽取大。 */
function widened(current: FitWidths, measured: FitWidths): FitWidths {
  return Object.fromEntries(Object.entries({ ...current, ...measured }).map(([key, width]) => [key, Math.max(width, current[key] ?? 0)]));
}

/**
 * 列 `fit` / `grow` 的实测与定宽(没有列写 `fit` / `grow`、手机卡片、有用户列宽时原样返回 `columns`,只挂关着的观察,不量)。
 * `fixed` = 交给 `tableScrollOf` 的定宽布局:宿主 `fixedLayout`,或按权重定宽。
 * 布局阶段量(首帧绘制前);重量时机:`triggers` / 列变化、根节点从隐藏变为显示、字体加载完、表体行增减、操作格里的动作变化。
 * 量值与当前的一样(变窄不超过 8px 不收)时不重渲染。
 */
interface FitFlags {
  /** 数据列 `fit` / `grow` 生效(表格形态、没有用户列宽)。 */
  active: boolean;
  /** 按权重定宽(数据列写了 `fit` / `grow`;操作列随权重一起算)。 */
  weighted: boolean;
  /** 操作列实测(表格形态;与用户列宽、定宽布局无关)。 */
  actions: boolean;
}

function resolveFitKeys<T>(flags: FitFlags, columns: ColumnsType<T>): string[] {
  const dataKeys = flags.weighted ? listFitKeys(columns) : [];
  const actionKeys = flags.actions || flags.weighted ? listActionsFitKeys(columns) : [];
  return actionKeys.length === 0 ? dataKeys : [...new Set([...dataKeys, ...actionKeys])];
}

function applyListFits<T>(columns: ColumnsType<T>, fits: FitWidths, space: GrowSpace, flags: FitFlags): ColumnsType<T> {
  if (flags.weighted) return listFittedColumns(columns, fits, space);
  return flags.actions ? listActionsFittedColumns(columns, fits) : columns;
}

function fitInputsOf(input: ColumnFitInput | undefined) {
  return {
    rootRef: input?.rootRef ?? NO_REF,
    reserved: input?.reserved ?? 0,
    triggers: input?.triggers ?? NO_TRIGGERS,
  };
}

function useFitFlags<T>(input: ColumnFitInput | undefined, columns: ColumnsType<T>, userSized: boolean): FitFlags {
  const active = input?.active === true && !userSized;
  const actions = (input?.actionsActive ?? input?.active) === true;
  const weighted = useMemo(() => active && isListWeighted(columns), [active, columns]);
  return useMemo(() => ({ active, weighted, actions }), [active, weighted, actions]);
}

function useListFit<T>(input: ColumnFitInput | undefined, columns: ColumnsType<T>, flags: { userSized: boolean; fixedLayout: boolean | undefined }): { columns: ColumnsType<T>; fixed: boolean } {
  const fit = useFitFlags(input, columns, flags.userSized);
  const { weighted } = fit;
  const { rootRef, reserved, triggers } = fitInputsOf(input);
  const keys = useMemo(() => resolveFitKeys(fit, columns), [fit, columns]);
  const signature = keys.join("\n");
  const measuring = keys.length > 0;
  const [fits, setFits] = useState<FitWidths>(NO_WIDTHS);
  // 一个观察器(共用)同时给容器宽与「从隐藏变为显示」。
  const available = useElementSize(rootRef, { axis: "width", hysteresis: 1, enabled: weighted || measuring, shared: true }).width;
  const shown = available > 0;
  const measure = useCallback((keep = false) => {
    const root = rootRef.current;
    if (!signature || !root || !hasLayout(root)) return;
    const measured = measureListFitColumns(root, signature.split("\n"), keep);
    setFits((current) => settleFitWidths(current, keep ? widened(current, measured) : measured, null));
  }, [rootRef, signature]);
  useFontsMeasure(measure, measuring);
  const observer = useBodyRowsMeasure({ rootRef, measure, enabled: measuring, actions: fit.actions && listActionsFitKeys(columns).length > 0 });
  // 每次提交后比一次(不在渲染里 setState):量的函数、列、显示与否、触发值任一按身份变了才量。没开按内容定宽的表格只走到第一行。
  const lastRef = useRef<readonly unknown[] | null>(null);
  useIsomorphicLayoutEffect(() => {
    if (!measuring) {
      lastRef.current = null;
      return;
    }
    const current = [measure, columns, shown, ...triggers];
    if (sameValues(lastRef.current, current)) return;
    lastRef.current = current;
    measure();
    // 这次提交的表体增删已经量过:清掉观察器里的记录,下一个微任务不再量一遍。
    observer.current?.takeRecords();
  });
  const fitted = useMemo(() => applyListFits(columns, fits, { available, reserved }, fit), [fit, columns, fits, available, reserved]);
  return { columns: fitted, fixed: flags.fixedLayout === true || weighted };
}

const NO_FIT_COLUMNS: ColumnsType<never> = [];

/**
 * 只做操作列实测(不经列状态):`DensityTable` 没接列状态、列原样交给 antd 时用它,操作列照样按内容定宽。
 * 没有操作列时原样返回(身份不变);`columns` 为 `undefined`(JSX 子元素写列)时返回 `undefined`。
 */
export function useActionsColumnFit<T>(columns: ColumnsType<T> | undefined, input: ColumnFitInput): ColumnsType<T> | undefined {
  const fitted = useListFit(input, columns ?? (NO_FIT_COLUMNS as ColumnsType<T>), { userSized: false, fixedLayout: undefined }).columns;
  return columns === undefined ? undefined : fitted;
}

function sameValues(previous: readonly unknown[] | null, next: readonly unknown[]): boolean {
  return previous !== null && previous.length === next.length && previous.every((value, index) => Object.is(value, next[index]));
}

/**
 * 表格注入、不在宿主列里的列宽(给分余量 / 判断放不放得下预留):勾选列、拖柄列、`expandable` + `expandPlacement="column"` 的箭头列。
 * 只是估算:最后一个可伸展列不写数字宽,误差由浏览器落在它身上。
 */
export function listReservedWidth(props: { rowSelection?: { columnWidth?: unknown } | null; sortable?: unknown; expandable?: unknown; expandPlacement?: string }): number {
  const expandColumn = Boolean(props.expandable) && props.expandPlacement === "column";
  return selectionWidthOf(props.rowSelection) + (props.sortable ? SORT_COLUMN_WIDTH : 0) + (expandColumn ? EXPAND_COLUMN_WIDTH : 0);
}

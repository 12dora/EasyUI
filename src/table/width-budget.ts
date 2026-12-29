/**
 * 表格列宽预算(纯计算, 不依赖 React / antd 运行时)。
 *
 * 表格一律 `scroll.x = "max-content"`:列不收缩, 放不下就横向滚动。固定在右侧的操作列会盖住
 * 最后几列数据, 截图里很难看出来(例如 1116px 的客户表塞进不到 1000px 的卡片)。这里把
 * 「表格实际会画出的定宽列」加起来, 与容器宽度比, 超出就交给 `useWidthBudget` 提示。
 *
 * 口径(宁可少算, 不误报):
 *   - 数字 `width` 计入; 没有数字宽度的列计 `minWidth`(有的话), 否则计 0 ——
 *     所以有不定宽列时合计只是下限;
 *   - `hidden` 列、带 `responsive` 的列(当前断点可能被 antd 拿掉)不计;
 *   - 列组下钻到叶子列;
 *   - 勾选列按 `rowSelection.columnWidth`(数字)或 `SELECTION_COLUMN_WIDTH` 计;
 *     展开箭头列(`expandPlacement="column"`)已在列定义里, 带 `EXPAND_COLUMN_WIDTH`, 不重复加。
 *
 * 提示规则(避免对「本来就要横向滚动」的宽报表误报):
 *   - 有固定列(`fixed` 任一侧)时超出 = 固定列会盖住数据列, 开发期 `console.warn`;
 *   - 没有固定列时超出只是横向滚动, 不 warn, 但仍交给 `onOverflow`(`info.fixed === false`, 宿主自己决定);
 *   - `onOverflow` 只在「放得下 → 放不下」的转变时调用(同一列宽签名一次), 拖动改宽不会每帧都调。
 */

/** antd 勾选列宽(EasyUI 尺寸下 16px 勾选框 + 两侧 8px), 与展开箭头列同宽。 */
export const SELECTION_COLUMN_WIDTH = 32;

/** 超出后怎么处理提示:`"warn"`(默认)开发期 `console.warn` + `onOverflow`;`"off"` 关闭提示与 `onOverflow`(固定列防遮挡保护仍保持开启)。 */
export type WidthBudgetMode = "warn" | "off";

/** 一次超出的详情, 交给 `onOverflow`(宿主可以上报或在开发面板展示)。 */
export interface WidthBudgetOverflow {
  testId: string;
  /** 定宽列合计(px, 含勾选列与 `extra`)。 */
  sum: number;
  /** 表格根节点宽度(px)。 */
  container: number;
  /** 计入合计的每一列(`key` 取列的 `key` → `dataIndex` → `#序号`)。 */
  widths: ColumnWidthEntry[];
  /** 从左到右累加首次超出容器上限起的列(把总宽推过容器的超出列)。 */
  offending: ColumnWidthEntry[];
  /** 表格有固定列(超出时会盖住数据列);`false` 时超出只是横向滚动。 */
  fixed: boolean;
}

/** 列宽预算配置; 表格上的 `widthBudget` 属性与 `TableWidthBudgetProvider` 共用。 */
export interface WidthBudget {
  /** 默认 `"warn"`。`"off"` 关掉提示与 `onOverflow`(不影响固定列超出时的 `scroll.x` 防遮挡保护)。 */
  mode?: WidthBudgetMode;
  /** 额外计入的宽度(px):宿主自绘的勾选列、表格里别的固定装饰。 */
  extra?: number;
  /**
   * 从「放得下」变成「放不下」时调用(同一列宽签名只调一次, 拖动改宽不重复);有没有固定列都调,
   * 看 `info.fixed`。生产环境也会调 —— 只要给了它且没 `"off"`;`console.warn` 只在开发环境、且有固定列时出现。
   */
  onOverflow?: (info: WidthBudgetOverflow) => void;
}

export interface ColumnWidthEntry {
  key: string;
  width: number;
}

/** 只读列定义里与宽度有关的字段;antd 的 `ColumnsType` 可以直接传进来。 */
export interface WidthColumn {
  key?: unknown;
  dataIndex?: unknown;
  width?: unknown;
  minWidth?: unknown;
  hidden?: unknown;
  responsive?: unknown;
  fixed?: unknown;
  children?: unknown;
}

/** 容器宽度允许的误差(px):子像素取整不算超出。 */
const EPSILON = 1;

function isWidth(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function columnKeyOf(column: WidthColumn, index: number): string {
  if (typeof column.key === "string" || typeof column.key === "number") return String(column.key);
  if (Array.isArray(column.dataIndex)) return column.dataIndex.join(".");
  if (typeof column.dataIndex === "string" || typeof column.dataIndex === "number") return String(column.dataIndex);
  return `#${index}`;
}

/** 没有数字 `width` 的叶子列计多少;缺省 = `minWidth`(有的话)否则 0。 */
export type MissingWidth = (column: WidthColumn) => number;

function minWidthOrZero(column: WidthColumn): number {
  return isWidth(column.minWidth) ? column.minWidth : 0;
}

/**
 * 按权重定宽(列 `grow`)时最后一个可伸展列不写数字宽(定宽布局把剩余宽度全给它),它的基础宽记在这个内部标记上:
 * 列宽之和(`scroll.x`、列宽预算、虚拟表)照样把基础宽计进去,而列自己的 `minWidth`(拖宽下限)不被改写。
 * `Symbol.for`:随列展开复制;不为它连模块。
 */
export const SCROLL_FLOOR: unique symbol = Symbol.for("easyui.table.scrollFloor");

/** 列上 `SCROLL_FLOOR` 记的基础宽;没有时 0。 */
export function scrollFloorOf(column: object): number {
  const floor = (column as { [SCROLL_FLOOR]?: unknown })[SCROLL_FLOOR];
  return isWidth(floor) ? floor : 0;
}

function collectWidths(columns: readonly WidthColumn[], out: ColumnWidthEntry[], missing: MissingWidth): void {
  columns.forEach((column, index) => {
    if (column.hidden === true || column.responsive) return;
    if (Array.isArray(column.children) && column.children.length > 0) {
      collectWidths(column.children as readonly WidthColumn[], out, missing);
      return;
    }
    const width = isWidth(column.width) ? column.width : Math.max(scrollFloorOf(column), missing(column));
    if (width > 0) out.push({ key: columnKeyOf(column, index), width });
  });
}

/**
 * 列定义 → 计入的每列宽度(顺序同表头)。列宽预算、定宽 `scroll.x`、虚拟表 `scroll.x` 共用这一个遍历;
 * `missing` 决定没有数字宽度的列计多少(虚拟表按 `minWidthOf` 下限计)。
 */
export function columnWidths(columns: readonly WidthColumn[], missing: MissingWidth = minWidthOrZero): ColumnWidthEntry[] {
  const out: ColumnWidthEntry[] = [];
  collectWidths(columns, out, missing);
  return out;
}

/** 钉在末端侧:`fixed` 为 `"right"` / `"end"`(固定侧判定的唯一属主,`column-state` 的 `fixedSide` 也读它)。 */
export function isEndFixed(fixed: unknown): boolean {
  return fixed === "right" || fixed === "end";
}

/** 列定义里有没有固定列(下钻列组;`hidden` 列不算);`side: "right"` 只认右固定列(`"right"` / `"end"`)。 */
export function hasFixedColumn(columns: readonly WidthColumn[] | undefined, side?: "right"): boolean {
  return (columns ?? []).some((column) => {
    if (column.hidden === true) return false;
    if (Array.isArray(column.children) && column.children.length > 0) return hasFixedColumn(column.children as readonly WidthColumn[], side);
    if (side === "right") return isEndFixed(column.fixed);
    return Boolean(column.fixed);
  });
}

/** `rowSelection` → 勾选列宽;没有勾选时 0。 */
export function selectionWidthOf(rowSelection: { columnWidth?: unknown } | null | undefined): number {
  if (!rowSelection) return 0;
  return isWidth(rowSelection.columnWidth) ? rowSelection.columnWidth : SELECTION_COLUMN_WIDTH;
}

export interface BudgetWidthsInput {
  columns: readonly WidthColumn[] | undefined;
  /** 勾选列宽(`selectionWidthOf`), 0 = 没有。 */
  selection?: number;
  /** `WidthBudget.extra`。 */
  extra?: number;
}

/** 预算里的全部条目:勾选列在最前, 然后是各列, `extra` 在最后。 */
export function budgetWidths({ columns, selection = 0, extra = 0 }: BudgetWidthsInput): ColumnWidthEntry[] {
  const head: ColumnWidthEntry[] = isWidth(selection) ? [{ key: "selection", width: selection }] : [];
  const tail: ColumnWidthEntry[] = isWidth(extra) ? [{ key: "extra", width: extra }] : [];
  return [...head, ...columnWidths(columns ?? []), ...tail];
}

/** 列宽签名:同一签名在同一个表格实例里只提示一次。 */
export function widthSignature(widths: readonly ColumnWidthEntry[]): string {
  return widths.map((entry) => `${entry.key}:${entry.width}`).join("|");
}

export interface OverflowInput {
  testId: string;
  widths: readonly ColumnWidthEntry[];
  /** 表格根节点宽度;0 / 负数(未布局、`display: none`)视为未知, 不判定。 */
  container: number;
  /** 表格有固定列(`hasFixedColumn`), 默认 `false`。 */
  fixed?: boolean;
}

/** 从左到右累加首次超出容器上限起的所有列(把总宽推过容器的超出列)。 */
export function offendingColumns(widths: readonly ColumnWidthEntry[], container: number): ColumnWidthEntry[] {
  if (!(container > 0)) return [];
  let cursor = 0;
  return widths
    .filter((entry) => {
      cursor += entry.width;
      return cursor > container + EPSILON;
    })
    .map((entry) => ({ ...entry }));
}

/** 合计超出容器(超过 1px 误差)时返回详情, 否则 `null`。 */
export function widthBudgetOverflow({ testId, widths, container, fixed = false }: OverflowInput): WidthBudgetOverflow | null {
  if (!(container > 0)) return null;
  const sum = widths.reduce((total, entry) => total + entry.width, 0);
  if (sum <= container + EPSILON) return null;
  return {
    testId,
    sum: Math.round(sum),
    container: Math.round(container),
    widths: widths.map((entry) => ({ ...entry })),
    offending: offendingColumns(widths, container),
    fixed,
  };
}

/**
 * 属性与 Provider 合成最终配置;`null` = 关闭。
 * 属性优先:`false` / `mode: "off"` 一律关;属性对象逐键压过 Provider 的值(Provider 是 `false` 时只用属性)。
 */
export function resolveWidthBudget(prop: WidthBudget | false | undefined, context: WidthBudget | false | undefined): WidthBudget | null {
  if (prop === false) return null;
  const base = context === false ? (prop === undefined ? null : {}) : (context ?? {});
  if (base === null) return null;
  const merged: WidthBudget = { ...base, ...prop };
  return merged.mode === "off" ? null : merged;
}

/** 开发期提示文案(一行中文, 列出全部计入列与超出列, 带修法)。 */
export function widthBudgetMessage(info: WidthBudgetOverflow): string {
  const list = info.widths.map((entry) => `${entry.key} ${entry.width}`).join(" · ");
  const over = (info.offending ?? offendingColumns(info.widths, info.container))
    .map((entry) => `${entry.key} ${entry.width}`)
    .join(" · ");
  const detail = over ? `(超出列:${over})` : "";
  return (
    `[easy-ui] 表格 ${info.testId} 固定列宽合计 ${info.sum}px,超出容器 ${info.container}px:${list}${detail}。` +
    `${info.fixed ? "固定列会盖住数据列" : "表格将横向滚动"};请收窄列宽或拿掉次要列(widthBudget={false} 可关闭此提示)。`
  );
}

/* ---------- 按内容定宽(列 `fit`)与按权重分余量(列 `grow`)---------- */

/*
 * `EditableTable`(`editable-table-fit`)与列表表格 `ClientTable` / `DataTable`(`table-column-layout` 的 `listFittedColumns`)共用的纯计算。
 * 各表格先把自己的列换成 `FitSpec`(显式宽、`fit`、`grow`、表头所需、缺省下限 / 基础宽 / 缺省权重),再交给这里。
 * 放在这个无依赖的叶子模块里:列表表格的轻入口(`./table/data-table`)不为它多连模块。
 *
 * - 每列的基础宽:显式 `width` > `fit` 量出的宽(夹在 [max(下限, 表头所需), 上限])> 缺省基础宽,都不小于表头所需。
 * - 余量按 `grow` 比例分;最后一个可伸展列不写数字宽,由浏览器把剩下的全给它。
 * - `EditableTable`(缺省):可用宽先扣 `GROW_SLACK`(表格边框、拖柄的误差),放不下时各列停在基础宽。
 * - 列表表格(`shrink`):按真实容量判断放不放得下(不扣余地,不留 24px 死区);放不下时省略的 `fit` 列先往下限收窄,再不够才横向滚动。
 */

/** `fit` 缺省上限(px):再长的内容单行省略,悬停看全文。 */
export const FIT_MAX_WIDTH = 320;

/** 量出的宽比当前窄不超过这么多(px)时不收窄:吸收亚像素与字体抖动,列宽不来回跳。 */
export const FIT_SHRINK_HYSTERESIS = 8;

/** 分余量时预留给最后一个可伸展列的余地(px):表格边框等不在列定义里的宽由它吸收。 */
export const GROW_SLACK = 24;

/** 列的按内容定宽:`true` 用缺省上下限,或给 `{ min, max }`(px)。 */
export type ColumnFit = boolean | { min?: number; max?: number };

export interface ColumnSizes {
  width: number | undefined;
  minWidth: number | undefined;
}

/** 列 key → 实测的内容宽(px,未夹上下限)。 */
export type FitWidths = Readonly<Record<string, number>>;

export interface GrowSpace {
  /** 表格容器宽(px);0 = 还没量到。 */
  available: number;
  /** 列定义之外、表格注入的列宽(拖柄列、勾选列)。 */
  reserved: number;
}

/** 一列在定宽计算里的全部输入(各表格从自己的列定义换算)。 */
export interface FitSpec {
  key: string;
  /** 显式数字宽;有它就不量、不伸展。 */
  width: number | undefined;
  fit: ColumnFit | undefined;
  grow: number | undefined;
  /** 表头所需宽(`headerMinWidthOf`)。 */
  header: number;
  /** `fit` 的缺省下限(没写 `fit.min` 时)。 */
  floor: number;
  /** 既没有 `width` 也没有 `fit` 时的基础宽(不含表头抬宽)。 */
  base: number;
  /** 没写 `grow` 时的权重。 */
  defaultGrow: number;
  /** 放不下时可往 `fit` 下限收窄(单元格会省略、悬停看全文)。缺省不收。 */
  shrinkable?: boolean;
}

/** 这一列按内容定宽(显式 `width` 优先,不量)。 */
export function specFits(spec: { fit?: ColumnFit; width?: number }): boolean {
  return Boolean(spec.fit) && spec.width === undefined;
}

/** 表格按权重分余量:任一列写了 `fit`(且没写 `width`)或 `grow`。 */
export function specsWeighted(specs: readonly { fit?: ColumnFit; width?: number; grow?: number }[]): boolean {
  return specs.some((spec) => specFits(spec) || spec.grow !== undefined);
}

/** `fit` 列的上下限:下限 = max(`fit.min` ?? 缺省下限, 表头所需)(取整);上限 = `fit.max` ?? `FIT_MAX_WIDTH`,不小于下限。 */
export function fitBoundsOfSpec(spec: Pick<FitSpec, "fit" | "floor" | "header">): { min: number; max: number } {
  const options = typeof spec.fit === "object" ? spec.fit : {};
  const min = Math.ceil(Math.max(options.min ?? spec.floor, spec.header));
  return { min, max: Math.max(options.max ?? FIT_MAX_WIDTH, min) };
}

/** `fit` 列的宽:实测值夹在 [下限, 上限];还没量到时取下限。 */
export function fitWidthOfSpec(spec: Pick<FitSpec, "fit" | "floor" | "header">, measured: number | undefined): number {
  const { min, max } = fitBoundsOfSpec(spec);
  return measured === undefined ? min : Math.min(max, Math.max(min, Math.ceil(measured)));
}

/** 列的基础宽(分余量之前)。 */
export function baseWidthOfSpec(spec: FitSpec, fits: FitWidths): number {
  if (spec.width !== undefined) return Math.max(spec.width, spec.header);
  if (specFits(spec)) return fitWidthOfSpec(spec, fits[spec.key]);
  return Math.max(spec.base, spec.header);
}

/** 余量权重:显式 `width` 不伸展;没写 `grow` 取缺省权重。 */
export function growOfSpec(spec: Pick<FitSpec, "width" | "grow" | "defaultGrow">): number {
  if (spec.width !== undefined) return 0;
  if (spec.grow !== undefined) return Math.max(0, spec.grow);
  return spec.defaultGrow;
}

const total = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0);

function lastGrowing(grows: readonly number[]): number {
  for (let index = grows.length - 1; index >= 0; index -= 1) if ((grows[index] ?? 0) > 0) return index;
  return -1;
}

/** 容器没量到:可伸展列只给下限,按其中最大的预留(定宽布局下无 `width` 的列均分余量,谁也不被挤到自己的下限以下)。 */
function unmeasuredSizes(bases: readonly number[], grows: readonly number[]): ColumnSizes[] {
  const reserve = Math.max(0, ...bases.filter((_base, index) => (grows[index] ?? 0) > 0));
  return bases.map((base, index) => ((grows[index] ?? 0) > 0 ? { width: undefined, minWidth: reserve } : { width: base, minWidth: undefined }));
}

function distributedSizes(bases: readonly number[], grows: readonly number[], leftover: number): ColumnSizes[] {
  const weights = total(grows);
  const last = lastGrowing(grows);
  return bases.map((base, index) => {
    const grow = grows[index] ?? 0;
    if (grow === 0) return { width: base, minWidth: undefined };
    const share = Math.floor((leftover * grow) / weights);
    return index === last ? { width: undefined, minWidth: base + share } : { width: base + share, minWidth: undefined };
  });
}

/**
 * 放不下时可收窄的 `fit` 列往下限收:缺口按各列「基础宽 − 下限」的比例摊(整像素,余数逐列补齐,每列不超过自己的余地),
 * 收到下限为止;别的列(没写 `fit`、显式宽、不省略的 `fit` 列)保持基础宽。收完还放不下就横向滚动。
 */
function shrunkBases(specs: readonly FitSpec[], bases: readonly number[], deficit: number): number[] {
  const room = specs.map((spec, index) => (spec.shrinkable && specFits(spec) ? Math.max(0, (bases[index] ?? 0) - fitBoundsOfSpec(spec).min) : 0));
  const capacity = total(room);
  if (capacity <= 0) return [...bases];
  const take = Math.min(Math.ceil(deficit), capacity);
  const cuts = room.map((value) => Math.min(value, Math.floor((value * take) / capacity)));
  let rest = take - total(cuts);
  for (let index = 0; index < cuts.length && rest > 0; index += 1) {
    const extra = Math.min(rest, (room[index] ?? 0) - (cuts[index] ?? 0));
    cuts[index] = (cuts[index] ?? 0) + extra;
    rest -= extra;
  }
  return bases.map((base, index) => base - (cuts[index] ?? 0));
}

export interface WeightedOptions {
  /** 列表表格口径:按真实容量判断、放不下时先收窄 `shrinkable` 的 `fit` 列;缺省 `false`(`EditableTable`)。 */
  shrink?: boolean;
}

const fixedSizes = (widths: readonly number[]): ColumnSizes[] => widths.map((width) => ({ width, minWidth: undefined }));

/** 列表表格:按真实容量(不扣 `GROW_SLACK`)判断;放得下时余量(最多扣 `GROW_SLACK` 的余地)按权重分。 */
function listSizes(specs: readonly FitSpec[], bases: readonly number[], grows: readonly number[], space: GrowSpace): ColumnSizes[] {
  const growing = total(grows) > 0;
  if (space.available <= 0) return growing ? unmeasuredSizes(bases, grows) : fixedSizes(bases);
  const capacity = Math.floor(space.available - space.reserved);
  const needed = total(bases);
  if (needed > capacity) return fixedSizes(shrunkBases(specs, bases, needed - capacity));
  if (!growing) return fixedSizes(bases);
  const free = capacity - needed;
  return distributedSizes(bases, grows, free - Math.min(GROW_SLACK, free));
}

/** 按权重分余量后的各列宽(与 `specs` 同序)。 */
export function weightedSizesOfSpecs(specs: readonly FitSpec[], fits: FitWidths, space: GrowSpace, options: WeightedOptions = {}): ColumnSizes[] {
  const bases = specs.map((spec) => baseWidthOfSpec(spec, fits));
  const grows = specs.map(growOfSpec);
  if (options.shrink) return listSizes(specs, bases, grows, space);
  if (total(grows) === 0) return fixedSizes(bases);
  if (space.available <= 0) return unmeasuredSizes(bases, grows);
  const leftover = space.available - space.reserved - GROW_SLACK - total(bases);
  // 放不下:各列停在基础宽,表格按列宽之和画、横向滚动(可伸展列不再均分,宽的 `fit` 列不被挤窄)。
  if (leftover <= 0) return fixedSizes(bases);
  return distributedSizes(bases, grows, leftover);
}

/**
 * 新量出的宽与当前宽合并:变宽立即跟上;变窄超过 `FIT_SHRINK_HYSTERESIS` 且焦点不在这一列(下拉没开、没在输入)才收窄。
 * 没有变化时返回 `current` 本身(不重渲染)。
 */
export function settleFitWidths(current: FitWidths, measured: FitWidths, focused: string | null): FitWidths {
  const next: Record<string, number> = {};
  let changed = Object.keys(current).length !== Object.keys(measured).length;
  for (const [key, width] of Object.entries(measured)) {
    const previous = current[key];
    const keep = previous !== undefined && width < previous && (previous - width <= FIT_SHRINK_HYSTERESIS || key === focused);
    next[key] = keep && previous !== undefined ? previous : width;
    if (next[key] !== previous) changed = true;
  }
  return changed ? next : current;
}

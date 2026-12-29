"use client";

/**
 * `ClientTable` — the in-memory list table.
 *
 * `DataTable`'s sibling: the rows are one array (API keys, import results,
 * collaborators), there is no server paging, and sorting / keyword filtering
 * happen in memory — so there is no `TableQuery` either. Everything else stays
 * identical: density-driven `size` (default middle), `TABLE_SCROLL` so a narrow screen scrolls
 * horizontally instead of squeezing the columns, the shared empty state and the
 * same sort tooltips.
 *
 * **Sort state is the host's to observe.** The column sort is one `TableSort`
 * (`{ key, order }`, the same value `DataTable` keeps in its `TableQuery`):
 * controlled through `sort` + `onSortChange`, or uncontrolled from
 * `defaultSort`. The header click and the phone cards' sort picker both go
 * through `onSortChange`; the table always writes the value back onto the
 * sortable columns as `sortOrder` (column `defaultSortOrder` / `sortOrder` are
 * superseded by it). Single-column only: antd's `sorter.multiple` collapses
 * to the last clicked column. A sortable column needs a sort key (`dataIndex`
 * or `key`); a keyless one is sorted by antd locally and never reported.
 *
 * Search and filtering still live in the header only: decorate columns with
 * `clientSearchColumn` / `filterColumn` and one header action comes back through
 * `onFilters`, keyed by the column's `param`. Filtering the rows is the caller's.
 *
 * **Paging is local.** A list handed over in one array still must not render as
 * 800 `<tr>`: the table pages it itself (20 rows, bottom-right, `size="small"`)
 * and `hideOnSinglePage` keeps the chrome away from the short lists this table
 * was originally written for. The page index is this component's own state —
 * there is no query string to put it in. A new `rows` array that still holds
 * any earlier row (by `rowKey`: an edit in place, a delete, an append) keeps
 * the page, clamped to the last one; a disjoint result set, a different header
 * filter (a `clientSearchColumn` with a `subject` lets antd filter the rows,
 * and antd counts the *filtered* rows for the pager) or a new caller `pageSize`
 * returns to page 1. Rows are compared by content (row count + `rowKey`s), so
 * a parent that hands over a fresh array every render (`rows={list ?? []}`,
 * `rows={[...rows]}`) costs nothing. antd clamps the desktop pager against its
 * own filtered rows; the phone cards are clamped to the filtered row count. Pass `pagination={false}` for an
 * unpaginated table; above `AUTO_VIRTUAL_ROWS` rows it scrolls virtually
 * (see `virtual`).
 */

import { Table } from "antd";
import type { ColumnsType, TablePaginationConfig, TableProps } from "antd/es/table";
import { useMemo, useRef, useState, type Key, type ReactNode } from "react";

import { useClientPaging, type ClientPaging, type ClientPagingScope } from "./client-table-paging";
import { useClientTableSort, type ClientTableSort } from "./client-table-sort";
import type { DataTableLabels } from "./data-table";
import { useActionsColumns, useCardsVersion, type DataTableActions } from "./data-table-actions";
import { cardsPager, tablePager } from "./data-table-pager";
import { RefreshFrame, loadState, tableLoad, useFirstLoadSpin, type TableAsyncState } from "./data-table-refresh";
import type { ExpandToggleLabel, ExpandToggleTestId } from "./data-table-expand";
import { useExpandLayout, type ExpandLayoutOptions, type ExpandPlacement } from "./data-table-expand-column";
import { filterPatch, tableRootClassName, useCellPadStyle, withCellPadClass, type TableAntdProps, type TableCellPaddingProps } from "./data-table-shell";
import { SORT_DIRECTIONS_FLIP } from "./data-table-sort";
import { useStableHandler, useTableLocale, useTableOnRow } from "./data-table-wiring";
import {
  antdComponentsOf,
  columnWidthBudget,
  densityOrContext,
  expandChildrenName,
  overflowAttrOf,
  rowMotionOn,
  rowsOrEmpty,
  tableLayoutProps,
  useColumnDividers,
  useRowDivider,
  virtualTableProps,
  type TableDividerProps,
} from "./table-antd-layout";
import type { TableColumns } from "./table-column-types";
import { cardsExpandable, useSplitExpandable, type TableExpandable } from "./table-expandable";
import { filterViewKey, isViewAction, TableExpandMotion, useTableExpandedKeys } from "./table-expand-motion";
import { useRowActivation, type RowActivationOptions } from "./row-activation";
import { useRowLocate } from "./row-locate";
import { useTableRowMotion, type RowMotionProp } from "./row-motion-prop";
import { TableCards, type TableCardsPagination } from "./table-cards";
import { useCardsMode, type TableMobileMode } from "./table-cards-mode";
import type { CardClassName } from "./table-cards-tree";
import { listReservedWidth, useColumnLayout, type TableColumnLayoutProps } from "./table-column-layout";
import { useMeasureSafeComponents } from "./table-measure";
import { useTableSortable, type TableSortable } from "./table-sortable";
import { clientTotals, filteredTotals } from "./table-totals";
import { useTableSummary } from "./table-totals-footer";
import { mergeBlocked, motionWithMerge, useMergedColumns } from "./table-merge";
import { autoVirtualBlocked, resolveVirtual, useTableVirtual, virtualRootClassName, VirtualFrame, type TableVirtual } from "./table-virtual";
import { tableSizeOf, useTableDensity, type TableDensity } from "./table-density";
import { DEFAULT_PAGE_SIZE } from "./table-query";
import type { TableSortStateProps } from "./table-sort-state";
import { useTableLabels } from "./use-table-labels";
import { useWidthBudget } from "./use-width-budget";
import { selectionWidthOf, type WidthBudget } from "./width-budget";
import { filterRows, withoutControlledSearch } from "./table-cards-columns";
import type { UiLocale } from "../label-locale";

/** Local pager options. `false` (instead of this object) renders every row, unpaginated. */
export interface ClientTablePagination {
  /** Rows per page; defaults to `DEFAULT_PAGE_SIZE` (20). */
  pageSize?: number;
  /** Offer `PAGE_SIZE_OPTIONS` in the pager; defaults to `true`. */
  showSizeChanger?: boolean;
}

/**
 * 数据从哪来:二选一,与 `DataTable` 的 `page` / `state` 同一套。
 * - `rows` + `loading`(布尔):已有行时的加载按行数推断为刷新(调暗 + 顶边进度条),没有行时 antd 转圈;
 * - `state`:直接交 `useAsyncData` 的结果(`rows = state.data ?? []`,转圈看 `state.loading`,
 *   刷新看 `state.refreshing`)。
 * 两者不能同时给(类型上排除);运行时若都给,显式 `rows` 压过 `state.data`,加载位以 `state` 为准。
 */
export type ClientTableSource<T extends object> =
  | { rows: readonly T[]; loading?: boolean; state?: never }
  | {
      /** `useAsyncData` 的结果(或任何带 `data` / `loading` / `refreshing` 的对象)。 */
      state: TableAsyncState<readonly T[]>;
      rows?: never;
      loading?: never;
    };

/**
 * 排序:`sort` + `onSortChange` 受控,或 `defaultSort` 非受控(见 `TableSortStateProps`)。
 * 表头点击与手机卡片的排序下拉都触发 `onSortChange`;表头第三次点击与 `DataTable` 一样翻向(升 ↔ 降),
 * 清掉排序用卡片排序下拉的「未排序」或受控地给 `sort={null}`。
 * 只支持单列排序;可排序列要有 `dataIndex` 或 `key` 才进这份状态(无 key 的列由 antd 本地排序,不上报)。
 */
export interface ClientTableBaseProps<T extends object> extends RowActivationOptions<T>, TableSortStateProps, TableColumnLayoutProps, TableCellPaddingProps, TableDividerProps<T> {
  /** Test id of the table root; the empty state is `<testId>-empty`. */
  testId: string;
  /**
   * 列定义:antd `ColumnsType<T>` 或 EasyUI `TableColumns<T>`(叶子 `MobileColumn` / 列组 `MobileColumnGroup`,
   * 可写 `divider`、`mobile` 等 EasyUI 列选项,列组的 `children` 同样)。
   */
  columns: TableColumns<T>;
  /** 缺省取 `TABLE_LABEL_CATALOG`(按 `locale`),逐键覆盖;`cards` / `dateRange` 同样只覆盖给出的键。 */
  labels?: Partial<DataTableLabels>;
  rowKey: TableProps<T>["rowKey"];
  /** Empty node; defaults to an `EmptyState` carrying `labels.empty`. */
  empty?: ReactNode;
  /** Fixed-right actions column (same column as `actionsColumn`); omit for no such column. */
  actions?: DataTableActions<T>;
  /**
   * 手机卡片的版本标记:操作列 / 单元格的渲染函数读了列身份之外的状态(ref、可变 store、只建一次的列里读到的权限 / 提交中)时,
   * 把那份状态交到这里,一变所有卡片重画。卡片是 `memo` 的,桌面表格不受影响;`actions.items` / `actions.note` 已自动计入。
   */
  cellsVersion?: unknown;
  /** Header search / filter change: every filtered column at once, keyed by `param`. */
  onFilters?: (filters: Record<string, string[]>) => void;
  rowSelection?: TableProps<T>["rowSelection"];
  /** Local pager; `false` renders all rows. Default `{ pageSize: 20, showSizeChanger: true }`. */
  pagination?: false | ClientTablePagination;
  /** 手机卡片里哪一列算动作列(默认 `"actions"`,即 `actions` 生成的那一列);`fixed: "right"` 的列同样算。 */
  actionsKey?: string;
  /**
   * 窄处的形态,与 `DataTable` 同一套:`"auto"`(默认)在紧凑版式(`useCompactLayout()`)下换成卡片列表,
   * `"table"` 始终保留横向滚动的表格。
   *
   * 卡片里的检索 / 筛选 / 排序 / 分页与表头同一份状态,所以来回切换不会丢页码或关键字。
   */
  mobile?: TableMobileMode;
  /**
   * 行高档位。缺省跟随 `TableDensityProvider`(没挂 Provider 时是 `DEFAULT_TABLE_DENSITY`,即 `"comfortable"`);
   * 显式给值就压过上下文 —— 极少数表(对账矩阵一类)才需要固定一档。
   */
  density?: TableDensity;
  /**
   * 横向滚动时两侧的边缘渐隐(有内容被藏住的那一侧才显示),默认 `true`。
   * 与 `DataTableShell` 同一套(跟随 antd 的滚动状态类,`table.css` 加强);手机卡片形态不适用。
   */
  scrollShadow?: boolean;
  /**
   * 手机卡片里隐藏空字段(空值、纯空白、占位符 `—`),缺省跟随 `TableDefaultsProvider`,再缺省 `true`;`false` 退回旧行为。
   * 单列要保留空行用列上的 `emptyValue: "show"`。见 `TableCards` 的同名属性。
   */
  hideEmptyFields?: boolean;
  /** 行样式,桌面表格与手机卡片共用(卡片的 indent = 层级;卡片上滤掉 `cursor-pointer`)。 */
  rowClassName?: TableProps<T>["rowClassName"];
  /**
   * antd 的可展开 / 树形配置,与 `DataTable` 同一套:不给 `expandIcon` 就用 EasyUI 箭头,
   * 首列多行文字共用一条左边线,`rows` 里没有可展开的行时不留箭头空槽;`expandedRowRender` 明细行表的箭头
   * 同样画进首个数据格(没有 antd 的独立展开列);手机卡片把子行排成缩进卡片;展开 / 收起动效由表格内置驱动。
   */
  expandable?: TableExpandable<T>;
  /**
   * 树形行的展开箭头放哪,与 `DataTable` 同一套(只管表格形态;手机卡片不变):
   * - `"inline"`(默认):箭头与首列内容同格,悬挂缩进;叶子行留等宽占位与父行对齐。
   * - `"column"`:箭头单独一条 32px 窄列(无标题,与勾选列同宽),名称列齐左、任何行都不留占位;
   *   子行内容按层级缩进 `childIndent`。适合分组行 + 大量独立行混排的数据。
   * 只对 EasyUI 箭头生效;宿主自定义 `expandIcon` / `expandedRowRender` 不受影响。
   * 「有没有父行」一旦为真就在这个表格实例里保持:翻到全是独立行的一页,箭头列照样留着、列位置不变。
   * 多出的是首列前的一列:`Table.Summary.Cell index` 要按含箭头列计(原来的 `n` 写成 `n + 1`,
   * 或开头补一个空 `Summary.Cell`,key 可用 `EXPAND_COLUMN_KEY`);列一律给 `key` 或 `dataIndex`
   * (antd 对两者都没有的列按位置认列,插列后非受控排序 / 筛选会对错列)。
   */
  expandPlacement?: ExpandPlacement;
  /** `expandPlacement="column"` 时子行内容每级缩进(px),默认 16。 */
  childIndent?: number;
  /** 手机卡片专用类名(`(record, { depth, index })`),排在 `rowClassName` 之后;桌面表格不用。见 `TableCards` 的同名属性。 */
  cardClassName?: CardClassName<T>;
  /**
   * EasyUI 展开箭头按行的读屏名字(`expanded` = 当前已展开),表格两种版式与手机卡片都用;给了就压过
   * `labels.expandRow` / `collapseRow`。`expandPlacement="column"` 时箭头与名称分处两格,建议带上行名:
   * `(row, open) => (open ? "收起 " : "展开 ") + row.name`。宿主自定义 `expandIcon` 不受影响。
   */
  expandToggleLabel?: ExpandToggleLabel<T>;
  /**
   * EasyUI 展开箭头按行的 `data-test-id`(叶子行占位同样带上),
   * 原样交给 `TableExpandIcon`;手机卡片的展开开关同样带上;桌面表格上宿主自定义 `expandIcon` 不受影响(卡片开关仍带)。
   */
  expandToggleTestId?: ExpandToggleTestId<T>;
  /**
   * 手机卡片缺省文案的语言(`zh-CN` / `en`);不给时跟随 `UiLocaleProvider`,再缺省中文。
   * `labels.cards` 给出的键照旧压过缺省。表头日期区间的语言在列工厂上给(`dateRangeColumn(col, { locale })`),
   * 没给同样跟随 `UiLocaleProvider`。
   */
  locale?: UiLocale;
  /** 列宽预算,与 `DataTable` 同一套:缺省跟随 `TableWidthBudgetProvider`;`false` 关闭。 */
  widthBudget?: WidthBudget | false;
  /** 行事件 / 属性,原样转给表格;卡片形态加在卡片根上。整行跳转优先用 `rowHref` / `onRowActivate`。 */
  onRow?: TableProps<T>["onRow"];
  /**
   * antd `Table.summary`(自定义合计行);只在桌面表格里显示,手机卡片不显示它。
   * 给了它就压过自动合计行(列上有 `aggregate: "sum"` 时 `ClientTable` 自己画合计行,见 `table-totals-footer`),不会出两条。
   */
  summary?: TableProps<T>["summary"];
  /** antd `Table.sticky`(表头吸顶);卡片形态不适用。 */
  sticky?: TableProps<T>["sticky"];
  /** 覆盖滚动配置;默认 `TABLE_SCROLL`。 */
  scroll?: TableProps<T>["scroll"];
  /** antd `Table` 的其余属性(逃生口,见 `TableAntdProps`)。 */
  antdProps?: TableAntdProps<T>;
  /** 行动画(进入 / 退出 / 重排 / 状态闪烁),与 `DataTable` 同一套(缺省关闭)。卡片形态同样生效。 */
  rowMotion?: RowMotionProp<T>;
  /** 行定位,与 `DataTable` 同一套:给了就把这一行滚进视野并闪一下底色;行在 DOM 里才生效(本地翻页翻到对应页后自动再试)。卡片形态同样生效。 */
  highlightRowKey?: Key;
  /**
   * 行拖拽排序(见 `TableSortable`):最前面注入拖柄列,指针拖动 / 键盘(空格拿起、↑↓ 移动、空格放下、Esc 取消)
   * 都回到 `onReorder(fromKey, toKey, position)`;紧凑版式下换成上移 / 下移按钮(卡片在底部动作行)。
   * 落点按屏幕上的同级行算(只在当前页、筛选 / 排序后的顺序里),树形表用 `constrain` 限定在兄弟之间。
   * 表头 / 卡片排序生效时自动停用(屏幕顺序不是数据顺序),拖柄(`aria-disabled`,仍可聚焦)经 `title` / `aria-describedby` 说明原因
   * (`labels.dragDisabledSorted`);筛选由宿主做,筛选中请给 `disabled` + `disabledReason`。
   */
  sortable?: TableSortable;
  /**
   * 虚拟滚动,与 `DataTable` 同一套:`{ height }` = 表体固定高度(px),`true` = 填满父容器(父容器要有确定高度,量不到时表体 480px)。
   * `scroll.x` = 列宽之和、`scroll.y` = 表体高度(宿主 `scroll` 的 x / y 被替换)。
   *
   * 不给时自动:`pagination={false}` 且行数 > `AUTO_VIRTUAL_ROWS`(200),又没用 `sortable` / `rowMotion` / `expandable` /
   * `antdProps.components` / `summary` / 合并列(列选项 `merge`)、`rowKey` 是字段名(函数 `rowKey` 不自动,要虚拟就显式给),就按 `true` 打开。
   * `false` = 明确不要,`true` / `{ height }` = 强制。强制打开时 `summary` 要直接返回 `<Table.Summary fixed="bottom">`
   * (普通合计行与包了一层组件的合计在虚拟表体里被 antd 静默丢掉;列上 `aggregate: "sum"` 的自动合计行本来就是吸底的),
   * `rowKey` 只按记录取 key(虚拟列表调 `rowKey(record)` 不带序号)。
   *
   * 虚拟模式下不生效:行动画、表头测宽行静默化、单元格悬停补溢出 `title`;列宽按 `width` 定死(没给的按下限);
   * 不能与 `sortable` 同时用(开发期抛错)。手机卡片形态不虚拟化。
   */
  virtual?: TableVirtual;
}

export type ClientTableProps<T extends object> = ClientTableBaseProps<T> & ClientTableSource<T>;

/** 空数组只建一次:`state.data` 为 null 时每次渲染给同一个引用。 */
const NO_ROWS: readonly never[] = [];

type TableOnChange<T> = NonNullable<TableProps<T>["onChange"]>;

export function ClientTable<T extends object>(props: ClientTableProps<T>) {
  const { testId, rowKey, rowSelection } = props;
  const pagination = paginationProp(props.pagination);
  const load = tableLoad(props.rows, props.loading, props.state);
  const rows: readonly T[] = rowsOrEmpty(load.data, NO_ROWS);
  const labels = useTableLabels(props.labels, props.locale);
  const rootRef = useRef<HTMLDivElement>(null);
  const { expandable: rawExpandable, toggleOnRowClick } = useSplitExpandable(props.expandable);
  const [viewTick, setViewTick] = useState(0);
  const cellPadStyle = useCellPadStyle(props.cellPaddingInline);
  // EasyUI 列类型 → antd 列类型(超集到子集,不用断言);往下全按 antd 的类型走。
  const hostColumns: ColumnsType<T> = props.columns;
  const columns = useColumnDividers(useActionsColumns(hostColumns, props.actions));
  const rowClassName = useRowDivider(props.rowClassName, props.rowDivider);
  const cardsVersion = useCardsVersion(props.cellsVersion, props.actions);
  const cards = useCardsMode(props.mobile);
  const [paging, setPaging] = useClientPaging(rows, columns, pageSizeOf(pagination), rowKey, pagingScope(pagination, cards));
  const context = useTableDensity();
  // 排序状态在这一层(受控时在宿主):卡片里选的排序,转回桌面表格后还得算数(页码同理)。
  const sortState = useClientTableSort(props, columns);
  const exp = useTableExpandedKeys(rawExpandable, rows, rowKey, { antdProps: props.antdProps, columns: sortState.columns, sort: sortState.sort, pager: pagination === false ? null : paging });
  const { expandable, expandedKeys } = exp;
  // 列设置 / 列宽(与 DataTable 同一套):顺序、隐藏、用户列宽落到列上,表头加拖柄;列 `fit` / `grow` 在列状态之后按本页内容定宽。
  const fit = { rootRef, active: !cards, reserved: listReservedWidth(props), triggers: [rows, paging, sortState.sort, densityOrContext(props.density, context.density), props.cellPaddingInline] };
  const virtualProp = resolveVirtual({ virtual: props.virtual, paged: pagination !== false, rowCount: rows.length, unsupported: autoVirtualBlocked(props) });
  const layout = useColumnLayout<T>({ ...props, columns: sortState.columns, labels: labels.columnSettings, fit, virtual: Boolean(virtualProp) });
  const virtual = useTableVirtual(virtualProp, props.sortable);
  const activation = useRowActivation<T>({ rowHref: props.rowHref, onRowActivate: props.onRowActivate });
  // 卡片形态由 TableCards 自己接行动画,这一层关掉。
  const motion = useTableRowMotion<T>(rows, {
    rowKey,
    prop: props.rowMotion,
    containerRef: rootRef,
    // 虚拟表体滚出视口的行本来就会卸载,行动画不适用。
    // 有合并列时关掉:跨行的格子会整格淡出 / 闪动(见 `table-merge`)。
    active: motionWithMerge(rowMotionOn(cards, virtual.height), hostColumns),
    childrenColumnName: expandChildrenName(expandable),
  });
  useRowLocate(rootRef, props.highlightRowKey, motion.rows);
  const filtered = useFilteredHandler(setPaging, props.onFilters);
  // 测宽行里的表头副本不带 testId / 可交互部件(见 table-measure);拖拽排序再包一层 body.row。
  const measured = useMeasureSafeComponents(antdComponentsOf(props.antdProps), virtual.height === undefined);
  const sorting = useTableSortable<T>({
    sortable: props.sortable,
    // 表头(或卡片)排序生效时自动停用,清掉排序后恢复;排序 key 对不上任何列不算排序。
    sorted: sortState.sorted,
    columns: layout.columns,
    expandable,
    components: measured,
    rowKey,
    labels,
    testId,
    selection: Boolean(rowSelection),
  });
  // 树形:`rows` 里一行父行都没有就不进树形模式(首列齐左);有父行时首列内容包成悬挂缩进。
  // 看全部 `rows` 而不只当前页:有一页出现父行,每页叶子行都留占位,翻页时首列不跳。
  const tree = useClientExpandLayout<T>(props, { columns: sorting.columns, expandable: sorting.expandable, rows, labels });
  const selection = selectionWidthOf(rowSelection);
  // 合计:`aggregate: "sum"` 的列对表头筛选后的行精确求和(桌面合计行与手机合计卡共用;筛选结果与卡片、分页共用一份缓存)。
  const totals = useMemo(() => filteredTotals(rows, tree.columns), [rows, tree.columns]);
  // 本地分页时另画「本页合计」:antd 交给 `summary` 的当前页行,同一套列求和(`clientTotals`)。
  const pageTotals = useMemo(() => (pagination === false ? undefined : (pageRows: readonly T[]) => clientTotals(pageRows, tree.columns)), [pagination, tree.columns]);
  const count = useMemo(() => (pagination === false || !totals ? undefined : filterRows(rows, tree.columns ?? []).length), [pagination, totals, rows, tree.columns]);
  const summary = useTableSummary({ host: props.summary, columns: tree.columns, totals, pageTotals, total: count, labels, selection: Boolean(rowSelection), expandable: tree.expandable, testId, rows: motion.rows });
  // 用户拖过的列宽压过列宽预算(同 DataTable)。
  const overflowing = useWidthBudget(rootRef, { testId, columns: tree.columns, selection, active: !cards, budget: columnWidthBudget(layout.sized, props.widthBudget) });
  const onRow = useTableOnRow<T>({ onRow: props.onRow, withRowMotion: motion.withRowMotion, toggleOnRowClick, expandable, activation });
  const onChange = useClientTableChange<T>(setPaging, sortState.onHeaderSort, filtered, hostColumns, () => setViewTick((n) => n + 1));
  const desktopPager = useDesktopPager(pagination, paging, labels.pageSize);
  const cardsPagination = useMemo(() => cardsPaging(pagination, paging, setPaging), [pagination, paging, setPaging]);
  const cardsExpand = useMemo(() => cardsExpandable(expandable, toggleOnRowClick), [expandable, toggleOnRowClick]);
  // 已有行时的加载是刷新:行留在原地调暗 + 顶边进度条,antd 的转圈遮罩只留给首次加载(同 DataTable)。
  const { refreshing, spinner, firstLoadSpin } = useClientLoad(load, motion.rows.length);
  const viewKey = clientViewKey(paging, sortState.sort, viewTick, cards, filterViewKey(tree.columns));
  const locale = useTableLocale(props.empty, labels, testId, spinner);
  const mergedColumns = useClientMerge<T>({ columns: tree.columns, rows: motion.rows, sortState, paging, paged: pagination !== false, cards, virtualHeight: virtual.height, expandable: rawExpandable, sortable: props.sortable });
  if (cards) {
    return (
      <div data-test-id={testId} data-part="table-root">
        {layout.toolbar}
        {sorting.wrap(
          <TableCards<T>
            {...props}
            expandable={cardsExpand}
            columns={sorting.columns}
            rows={rows}
            loading={load.loading}
            refreshing={load.refreshing}
            sort={sortState.sort}
            onSortChange={sortState.setSort}
            onFilters={filtered}
            pagination={cardsPagination}
            totals={totals}
            pageTotals={pageTotals}
            // 宿主 `cellsVersion` + `actions.items` / `actions.note`(操作列经 ref 读它们,列身份不变):变了卡片才重画。
            cellsVersion={cardsVersion}
          />,
        )}
      </div>
    );
  }
  const { scroll, tableLayout } = layout.scrollOf(props.scroll, tree.columns, selection, virtual.height, overflowing);
  return (
    <div ref={rootRef} className={withCellPadClass(virtualRootClassName(tableRootClassName(props.scrollShadow, layout.sized, overflowing), virtual), props.cellPaddingInline)} style={cellPadStyle} data-test-id={testId} data-part="table-root" data-overflow-x={overflowAttrOf(overflowing)}>
      {layout.toolbar}
      <VirtualFrame layout={virtual}>
        <RefreshFrame testId={testId} refreshing={refreshing}>
          {sorting.wrap(
            <TableExpandMotion containerRef={rootRef} mode="table" expandedKeys={expandedKeys} rows={motion.rows} rowKey={rowKey as TableProps<object>["rowKey"]} childrenColumnName={exp.childrenColumnName} hasDetail={exp.hasDetail} viewKey={viewKey} disabled={virtual.height !== undefined} loading={load.loading || refreshing} scrollY={Boolean(scroll?.y)}>
              <Table<T> sortDirections={SORT_DIRECTIONS_FLIP} {...props.antdProps} {...tableLayoutProps(tableLayout)} {...virtualTableProps(virtual.height)} components={layout.components(sorting.components)} rowClassName={rowClassName} size={tableSizeOf(densityOrContext(props.density, context.density))} scroll={scroll} sticky={props.sticky} summary={summary} rowKey={rowKey} loading={firstLoadSpin} columns={mergedColumns} dataSource={motion.rows as T[]} rowSelection={rowSelection} expandable={tree.expandable} onRow={onRow} pagination={desktopPager} locale={locale} onChange={onChange} />
            </TableExpandMotion>,
          )}
        </RefreshFrame>
      </VirtualFrame>
    </div>
  );
}

function clientViewKey(paging: ClientPaging, sort: ClientTableSort<unknown>["sort"], tick: number, cards: boolean, filters: string): string {
  return `${paging.page}:${paging.pageSize}:${sort?.key ?? ""}:${sort?.order ?? ""}:${tick}:${cards}:${filters}`;
}

/** 树形 / 展开版式的接线(默认 EasyUI 箭头、按行读屏名字与 testId、展开列版式),参数取自表格属性。 */
function useClientExpandLayout<T extends object>(
  props: ClientTableProps<T>,
  input: Pick<ExpandLayoutOptions<T>, "columns" | "expandable" | "rows" | "labels">,
) {
  return useExpandLayout<T>({
    ...input,
    selection: Boolean(props.rowSelection),
    defaultIcon: Boolean(props.expandable),
    toggleLabel: props.expandToggleLabel,
    toggleTestId: props.expandToggleTestId,
    placement: props.expandPlacement,
    childIndent: props.childIndent,
    rowKey: props.rowKey,
  });
}

/** 刷新 / 首次加载转圈(`loadState`)+ 延迟出现的首次转圈(`useFirstLoadSpin`)。 */
function useClientLoad(load: { loading: boolean; refreshing?: boolean }, rowCount: number) {
  const state = loadState(load, rowCount);
  const firstLoadSpin = useFirstLoadSpin(state.spinner);
  return { ...state, firstLoadSpin };
}

interface ClientMergeInput<T> {
  columns: ColumnsType<T> | undefined;
  rows: readonly T[];
  sortState: ClientTableSort<T>;
  paging: ClientPaging;
  paged: boolean;
  cards: boolean;
  virtualHeight: number | undefined;
  expandable: unknown;
  sortable: unknown;
}

/**
 * 列选项 `merge`(见 `table-merge`):按屏上的顺序 —— 表头筛选、这一层的排序、本地页码 —— 算跨行。
 * antd 自排无 key 列期间(`sorted` 却没有 `sort`)屏幕顺序这一层不知道,不合并;
 * 行拖拽(`sortable`)生效时(没有表头排序)也不合并。
 */
function useClientMerge<T>({ columns, rows, sortState, paging, paged, cards, virtualHeight, expandable, sortable }: ClientMergeInput<T>): ColumnsType<T> | undefined {
  const unknownOrder = sortState.sorted && sortState.sort === null;
  return useMergedColumns<T>({ columns, rows, sort: sortState.sort, pager: paged ? paging : null, off: mergeBlocked({ cards, virtualHeight, expandable, unknownOrder, sortable, sorted: sortState.sorted }) });
}

/** 筛选改动(表头那条路走 `onChange`,卡片这条路直接调):回第 1 页再交给宿主。身份恒定。 */
function useFilteredHandler(
  setPaging: (update: (current: ClientPaging) => ClientPaging) => void,
  onFilters: ((filters: Record<string, string[]>) => void) | undefined,
) {
  return useStableHandler((filters: Record<string, string[]>) => {
    // 换了筛选条件,旧页码多半已经不存在了。
    setPaging((current) => ({ ...current, page: 1 }));
    onFilters?.(filters);
  });
}

/** antd `onChange` → 本地页码 / 排序状态 / 筛选回调(三者互斥)。身份恒定,调用时取最新的处理函数。 */
function useClientTableChange<T>(
  setPaging: (update: (current: ClientPaging) => ClientPaging) => void,
  onHeaderSort: (sorter: Parameters<TableOnChange<T>>[2]) => void,
  filtered: (filters: Record<string, string[]>) => void,
  columns: ColumnsType<T> | undefined,
  bumpView: () => void,
): TableOnChange<T> {
  const handler: TableOnChange<T> = (nextPagination, filters, sorter, extra) => {
    if (isViewAction(extra.action)) bumpView();
    if (extra.action === "paginate") {
      setPaging((current) => ({ page: nextPagination.current ?? 1, pageSize: nextPagination.pageSize ?? current.pageSize }));
      return;
    }
    // 表头排序也写进这一份状态,受控的 sortOrder 才不会把表头点击冻住。
    if (extra.action === "sort") onHeaderSort(sorter);
    // 受控检索列的关键词归宿主(`onSearch`),不随别的筛选报给 `onFilters`。
    else if (extra.action === "filter") filtered(filterPatch(withoutControlledSearch(columns, filters)));
  };
  return useStableHandler(handler);
}

/** 桌面分页器(右下角、小号、只有一页时整个不出现),按页码 / 页大小 / 文案记忆化。 */
/** 桌面表格的页码由 antd 按它筛出的行夹取;卡片没有 antd,在分页钩子里夹。 */
function pagingScope(pagination: false | ClientTablePagination, cards: boolean): ClientPagingScope {
  if (pagination === false) return "off";
  return cards ? "cards" : "table";
}

function useDesktopPager(pagination: false | ClientTablePagination, paging: ClientPaging, pageSizeLabel: string): false | TablePaginationConfig {
  const off = pagination === false;
  const showSizeChanger = off ? undefined : pagination.showSizeChanger;
  const { page, pageSize } = paging;
  return useMemo(
    () => (off ? false : tablePager({ current: page, pageSize, pageSizeLabel, showSizeChanger, local: true })),
    [off, page, pageSize, pageSizeLabel, showSizeChanger],
  );
}

/** 卡片分页与表格分页读同一份本地页码。 */
function cardsPaging(
  pagination: false | ClientTablePagination,
  paging: ClientPaging,
  setPaging: (next: ClientPaging) => void,
): false | TableCardsPagination {
  if (pagination === false) return false;
  return cardsPager({ current: paging.page, pageSize: paging.pageSize }, (page, pageSize) => setPaging({ page, pageSize }));
}

function pageSizeOf(pagination: false | ClientTablePagination): number {
  if (pagination === false) return DEFAULT_PAGE_SIZE;
  return pagination.pageSize ?? DEFAULT_PAGE_SIZE;
}

const DEFAULT_PAGINATION: ClientTablePagination = {};

function paginationProp(pagination: false | ClientTablePagination | undefined): false | ClientTablePagination {
  return pagination ?? DEFAULT_PAGINATION;
}

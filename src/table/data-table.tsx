"use client";

/**
 * `DataTable` — the server-paginated list table.
 *
 * Every list page goes through here: search / filter / sort live in the header
 * only (the three decorators in `table-columns.tsx`), the state lives in a
 * `TableQuery` only, and the table itself holds none of it — one header action
 * becomes one patch handed to the query hook, which updates the URL and the
 * request together.
 *
 * **Why this renders antd `Table` directly instead of `DataTableShell`.** The
 * shell is the lower-level boundary: it emits a comma-joined multi-column sort
 * string and owns its pagination config outright. A list page needs a single
 * `TableSort` kept in a `TableQuery` and a pagination block the caller can
 * extend (`pageSizeOptions`, `items_per_page` copy, `showSizeChanger: false`).
 * The shared parts are shared: the sort key (`sortKeyFrom`), the "third click
 * flips, never clears" policy (the URL has no way to express *explicitly
 * unsorted*: an absent `sort` is the table's default sort, so clearing would
 * silently come back on the next refresh) and the pager mapper (`tablePager`).
 */

import { Table } from "antd";
import type { ColumnsType, TablePaginationConfig, TableProps } from "antd/es/table";
import type { FilterValue, SorterResult, TableCurrentDataSource } from "antd/es/table/interface";
import { useEffect, useMemo, useRef, useState, type Key, type ReactNode } from "react";

import { useActionsColumns, type DataTableActions } from "./data-table-actions";
import { DataTableCards } from "./data-table-cards";
import type { ExpandToggleLabel, ExpandToggleTestId } from "./data-table-expand";
import { useExpandLayout, type ExpandPlacement } from "./data-table-expand-column";
import { serverPagerState, tablePager } from "./data-table-pager";
import { RefreshFrame, loadState, tableLoad, useFirstLoadSpin, type TableAsyncState } from "./data-table-refresh";
import { filterPatch, tableRootClassName, useCellPadStyle, withCellPadClass, type TableAntdProps, type TableCellPaddingProps } from "./data-table-shell";
import { SORT_DIRECTIONS_FLIP, sorterSort } from "./data-table-sort";
import { useStableHandler, useTableLocale, useTableOnRow } from "./data-table-wiring";
import { cardsExpandable, useSplitExpandable, type TableExpandable } from "./table-expandable";
import { filterViewKey, isViewAction, TableExpandMotion, useTableExpandedKeys } from "./table-expand-motion";
import { useRowActivation, type RowActivationOptions } from "./row-activation";
import { useRowLocate } from "./row-locate";
import { useTableRowMotion, type RowMotionProp } from "./row-motion-prop";
import type { TableCardsLabels } from "./table-cards";
import { useCardsMode, type TableMobileMode } from "./table-cards-mode";
import type { CardClassName } from "./table-cards-tree";
import type { ColumnSettingsLabels } from "./column-settings-labels";
import { listReservedWidth, useColumnLayout, type TableColumnLayoutProps } from "./table-column-layout";
import type { TableHeaderLabels } from "./table-columns";
import type { TableColumns } from "./table-column-types";
import { useMeasureSafeComponents } from "./table-measure";
import { useTableSortable, type TableSortable } from "./table-sortable";
import { useTableVirtual, virtualRootClassName, VirtualFrame, type TableVirtual } from "./table-virtual";
import { tableSizeOf, useTableDensity, type TableDensity } from "./table-density";
import { DEFAULT_PAGE_SIZE, type Page, type TableQuery, type TableQueryPatch } from "./table-query";
import type { TableSortLabels } from "./table-sortable-model";
import type { TableTotalLabels } from "./table-labels";
import { useTableSummary } from "./table-totals-footer";
import { mergeBlocked, motionWithMerge, useMergedColumns } from "./table-merge";
import {
  antdComponentsOf,
  columnWidthBudget,
  densityOrContext,
  expandChildrenName,
  overflowAttrOf,
  pageItemsOf,
  pageTotalOf,
  rowMotionOn,
  tableLayoutProps,
  useColumnDividers,
  useRowDivider,
  virtualTableProps,
  type TableDividerProps,
} from "./table-antd-layout";
import { useTableLabels } from "./use-table-labels";
import { useWidthBudget } from "./use-width-budget";
import { selectionWidthOf, type WidthBudget } from "./width-budget";
import { withoutControlledSearch } from "./table-cards-columns";
import type { UiLocale } from "../label-locale";

/**
 * Copy for the whole table — hosts pass one object from their message catalogue.
 * 行拖拽排序的 `dragHandle` / `dragRole` / `dragLifted` / `dragMoved` / `dragDropped` / `dragCancelled` /
 * `moveUp` / `moveDown` 都是可选键(只在给了 `sortable` 时用到),缺省按 `locale` 取 `TABLE_LABEL_CATALOG`;
 * `total` / `pageTotal` / `allTotal`(合计行第一格 / 手机合计卡标题,中文「合计」「本页合计」「全部合计」)同样可选。
 */
export interface DataTableLabels extends TableHeaderLabels, Partial<TableSortLabels>, Partial<TableTotalLabels> {
  sortAsc: string;
  sortDesc: string;
  empty: string;
  pageSize: string;
  /** 手机卡片列表补充文案(排序 / 全部 / 全选本页 / 选择 / 筛选);只覆盖给出的那几句,其余按 `locale` 取缺省值(默认中文)。 */
  cards?: Partial<TableCardsLabels>;
  /** 默认展开箭头的读屏名字(展开 / 收起);只在给了 `expandable` 时用到。 */
  expandRow?: string;
  collapseRow?: string;
  /** 列设置浮层与表头列宽拖柄的文案(列设置 / 显示 / 重置 / 拖动调整列宽);只覆盖给出的键。 */
  columnSettings?: Partial<ColumnSettingsLabels>;
}

/**
 * 数据从哪来:二选一。
 * - `page` + `loading`(布尔):已有行时的加载按行数推断为刷新;
 * - `state`:直接交 `useAsyncData` 的结果(`page = state.data`,首载转圈看 `state.loading`,
 *   调暗 + 进度条看 `state.refreshing` —— 空页重取也不会像首次加载那样转圈)。
 * 两者不能同时给(类型上排除);运行时若都给,显式 `page` 压过 `state.data`,加载位以 `state` 为准。
 */
export type DataTableSource<T extends object> =
  | {
      /** Server page; `null` means "not loaded yet" (first paint or an error). */
      page: Page<T> | null;
      loading?: boolean;
      state?: never;
    }
  | {
      /** `useAsyncData` 的结果(或任何带 `data` / `loading` / `refreshing` 的对象)。 */
      state: TableAsyncState<Page<T>>;
      page?: never;
      loading?: never;
    };

/**
 * 列设置与列宽(`TableColumnLayoutProps`):`columnSettings` 显示列设置按钮;列上 `resizable`(或 `TableColumnDefaultsProvider`
 * 的 `resizable` / `resizableColumns`)出现表头列宽拖柄;顺序 / 隐藏 / 列宽记在 `columnState`(受控)或表格自己
 * (`columnStorageKey` / Provider 自动键,存 Provider 的 `store` 或 localStorage)。
 * 有用户列宽时表格改 `tableLayout="fixed"`、`scroll.x` = 列宽之和,列宽预算不再提示(宽度是用户定的)。
 */
export interface DataTableBaseProps<T extends object> extends RowActivationOptions<T>, TableColumnLayoutProps, TableCellPaddingProps, TableDividerProps<T> {
  /** Test id of the table root; the empty state is `<testId>-empty`. */
  testId: string;
  /**
   * 列定义:antd `ColumnsType<T>` 或 EasyUI `TableColumns<T>`(叶子 `MobileColumn` / 列组 `MobileColumnGroup`,
   * 可写 `divider`、`mobile` 等 EasyUI 列选项,列组的 `children` 同样)。
   */
  columns: TableColumns<T>;
  /**
   * 检索 / 筛选 / 排序 / 分页的唯一状态。排序即 `query.query.sort`(`TableSort`):宿主读它观察,
   * `query.setSort` / `apply({ sort })` 改它,`defaults.sort` 是初始排序;表头与手机卡片两条路径都写回这里。
   */
  query: TableQuery;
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
  /** 手机卡片里哪一列算动作列(默认 `"actions"`,即 `actions` 生成的那一列);`fixed: "right"` 的列同样算。 */
  actionsKey?: string;
  rowSelection?: TableProps<T>["rowSelection"];
  /** Override the page-size options (dialog tables often start at 10). */
  pageSizeOptions?: readonly number[];
  /**
   * Override the rest of the pagination config (e.g. `showSizeChanger: false`). 位置用 antd 6 的 `placement`
   * (缺省右下角 `["bottomEnd"]`);旧名 `position` 不在类型里(antd 里 `placement` 压过它,给了也不生效)。
   */
  pagination?: Omit<Partial<TablePaginationConfig>, "position">;
  /**
   * 窄处的形态:`"auto"`(默认)在紧凑版式(`useCompactLayout()`:工作区 / 所在 Dialog、SlideOver 窄于 ws-md,
   * AppShell 之外按视口 < 48rem)下换成卡片列表;`"table"` 始终保留横向滚动的表格。
   * 与 Card `phoneSurface="plain"` 同一判定,卡片列表不会套在带框的卡片里。
   *
   * 只有个位数窄列、或者行与行之间必须对齐着比的表(对账、金额矩阵)才值得 `"table"`。
   */
  mobile?: TableMobileMode;
  /**
   * 行高档位。缺省跟随 `TableDensityProvider`(没挂 Provider 时是 `DEFAULT_TABLE_DENSITY`,即 `"comfortable"`);
   * 显式给值就压过上下文。
   */
  density?: TableDensity;
  /**
   * antd 的可展开 / 树形配置,原样转给表格:`expandedRowKeys` + `onExpand`(受控,宿主可以在
   * 展开时懒加载子行)、`rowExpandable`、`childrenColumnName`、`indentSize`、`expandedRowRender`……
   * 不给 `expandIcon` 就用 EasyUI 的旋转箭头(首列多行文字共用一条左边线;当前页没有可展开的行时
   * 不留箭头空槽)。`expandedRowRender` 明细行表同样把箭头画进首个数据格(没有 antd 的独立展开列,
   * 所以类型里没有 `columnTitle` / `columnWidth` / `fixed`;`expandIconColumnIndex` 沿用 antd 树形口径:无勾选列时 n = 第 n 个数据列(从 0 起),有勾选列时 n = 第 n−2 个数据列)。手机卡片形态里,展开行的子行(或
   * `expandedRowRender` 的内容)以缩进卡片排在父卡片下面。展开 / 收起动效由表格内置驱动(无额外状态)。
   */
  expandable?: TableExpandable<T>;
  /**
   * 树形行的展开箭头放哪(只管表格形态;手机卡片不变):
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
  /**
   * 行 class,桌面表格原样用;手机卡片也加在卡片根上(`indent` = 卡片层级),但滤掉表格行交互专用的
   * `cursor-pointer`。
   */
  rowClassName?: TableProps<T>["rowClassName"];
  /**
   * 行事件 / 属性,原样转给表格;卡片形态加在卡片根上(`index` = 卡片在本页同级里的序号)。
   * 整行跳转优先用 `rowHref` / `onRowActivate`(键盘、⌘/Ctrl/中键新标签页、聚焦环都已处理)。
   */
  onRow?: TableProps<T>["onRow"];
  /**
   * antd `Table.summary`(自定义合计行);只在桌面表格里显示,手机卡片不显示它。
   * 给了它就压过自动合计行(`Page.totals` 有值时 `DataTable` 自己画合计行,见 `table-totals-footer`),不会出两条。
   */
  summary?: TableProps<T>["summary"];
  /** antd `Table.sticky`(表头吸顶);卡片形态不适用。 */
  sticky?: TableProps<T>["sticky"];
  /** 覆盖横向 / 纵向滚动配置;默认 `TABLE_SCROLL`(列保持宽度,窄处横向滚动)。 */
  scroll?: TableProps<T>["scroll"];
  /** antd `Table` 的其余属性(逃生口,见 `TableAntdProps`);EasyUI 管的属性用上面的同名属性改。 */
  antdProps?: TableAntdProps<T>;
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
  /**
   * 列宽预算:表格形态下定宽列合计(含勾选列、展开箭头列)超出表格根节点宽度时,开发期 `console.warn`
   * 一次,给了 `onOverflow` 就交给宿主(生产环境也调)。缺省跟随 `TableWidthBudgetProvider`;`false` 关闭提示与 `onOverflow`
   * (固定列超出时的 `scroll.x` 防遮挡保护始终保持开启)。
   */
  widthBudget?: WidthBudget | false;
  /**
   * 行动画(`useRowMotion`):进入 / 退出 / 重排 / 状态闪烁,桌面表格与手机卡片同一口径。缺省关闭。
   * `true` = 新增行淡入、消失的行原位淡出后再移除、其余行平移补位;对象 = 细调(`exit` 受控、`flash` 状态签名等)。
   * 翻页 / 换筛选(整页替换,含加载中 `page` 先置 `null` 再到新页)不播,分页表格可以直接开。
   */
  rowMotion?: RowMotionProp<T>;
  /** 行定位:给了就把这一行滚进视野并闪一下底色(从详情逐条浏览回到列表时用);行在当前页的 DOM 里才生效(翻到对应页后自动再试)。桌面表格与手机卡片同一口径。 */
  highlightRowKey?: Key;
  /**
   * 行拖拽排序,与 `ClientTable` 同一套(见 `TableSortable`),但**只在当前页内**:落点按屏幕上本页的同级行算,
   * 跨页移动做不到。`query` 上有排序(含 `defaults.sort`)时自动停用(拖柄说明原因,文案 `labels.dragDisabledSorted`)
   * —— 可排序列表不要配默认排序,
   * 后端按人工顺序返回即可。服务端顺序请在 `onReorder` 里保存后重载(`state.reload()`);页内调整之外的
   * 排序需求(整表任意位置)用 `ClientTable` 或专门的排序对话框。
   */
  sortable?: TableSortable;
  /**
   * 虚拟滚动(antd `Table virtual`),大量行一页显示时用:`{ height }` = 表体固定高度(px);`true` = 填满父容器
   * (父容器要有确定高度,量不到时表体 480px)。`scroll.x` 自动取列宽之和(列应给 `width`,没给的按下限计),
   * `scroll.y` 取表体高度(宿主 `scroll` 的 x / y 被替换)。虚拟模式下行动画关闭、表头测宽行静默化与单元格溢出 `title`、列选项 `merge` 不生效;
   * 不能与 `sortable` 同时用(开发期抛错)。手机卡片形态不虚拟化。`DataTable` 总是分页,不会自动打开虚拟滚动
   * (自动虚拟只在不分页的 `ClientTable` / `DataTableShell` 上)。
   */
  virtual?: TableVirtual;
}

export type DataTableProps<T extends object> = DataTableBaseProps<T> & DataTableSource<T>;


type TableOnChange<T> = NonNullable<TableProps<T>["onChange"]>;

export function DataTable<T extends object>(props: DataTableProps<T>) {
  const { testId, query, rowKey, actions, rowSelection } = props;
  // EasyUI 列类型 → antd 列类型(超集到子集,不用断言);往下全按 antd 的类型走。
  const columns: ColumnsType<T> = props.columns;
  const load = tableLoad(props.page, props.loading, props.state);
  const page = load.data;
  const items = pageItemsOf(page);
  const labels = useTableLabels(props.labels, props.locale);
  const clamping = useClampedPage(page, query);
  const rootRef = useRef<HTMLDivElement>(null);
  const { expandable: rawExpandable, toggleOnRowClick } = useSplitExpandable(props.expandable);
  const exp = useTableExpandedKeys(rawExpandable, items, rowKey, { antdProps: props.antdProps, columns });
  const { expandable, expandedKeys } = exp;
  const [viewTick, setViewTick] = useState(0);
  const cellPadStyle = useCellPadStyle(props.cellPaddingInline);
  const context = useTableDensity();
  const cards = useCardsMode(props.mobile);
  // 列 `fit` / `grow`:在列状态之后按本页内容定宽(见 table-column-layout)。
  const fit = { rootRef, active: !cards, reserved: listReservedWidth(props), triggers: [items, densityOrContext(props.density, context.density), props.cellPaddingInline] };
  const layout = useColumnLayout<T>({ ...props, columns: useColumnDividers(useActionsColumns(columns, actions)), labels: labels.columnSettings, fit, virtual: Boolean(props.virtual) });
  const rowClassName = useRowDivider(props.rowClassName, props.rowDivider);
  const actionColumns = layout.columns;
  const virtual = useTableVirtual(props.virtual, props.sortable);
  const activation = useRowActivation<T>({ rowHref: props.rowHref, onRowActivate: props.onRowActivate });
  // 卡片形态由 TableCards 自己接行动画,这一层关掉。
  const motion = useTableRowMotion<T>(items, {
    rowKey,
    prop: props.rowMotion,
    containerRef: rootRef,
    // 虚拟表体滚出视口的行本来就会卸载,行动画不适用。
    // 有合并列时关掉:跨行的格子会整格淡出 / 闪动(见 `table-merge`)。
    active: motionWithMerge(rowMotionOn(cards, virtual.height), columns),
    childrenColumnName: expandChildrenName(expandable),
  });
  useRowLocate(rootRef, props.highlightRowKey, motion.rows);
  // 测宽行里的表头副本不带 testId / 可交互部件(见 table-measure);拖拽排序再包一层 body.row。
  const measured = useMeasureSafeComponents(antdComponentsOf(props.antdProps), virtual.height === undefined);
  const sorting = useTableSortable<T>({
    sortable: props.sortable,
    // 有排序(表头点出的,或 `defaults.sort` 默认排序)时自动停用:屏幕顺序不是人工顺序。
    sorted: query.query.sort !== null,
    columns: actionColumns,
    expandable,
    components: measured,
    rowKey,
    labels,
    testId,
    selection: Boolean(rowSelection),
  });
  const allColumns = sorting.columns;
  // 树形:当前页一行父行都没有就不进树形模式(首列齐左);有父行时首列内容包成悬挂缩进。
  // `expandPlacement="column"` 时箭头单独一列,名称列齐左、子行内容按层级缩进。
  const tree = useExpandLayout<T>({
    columns: allColumns,
    expandable: sorting.expandable,
    rows: items,
    selection: Boolean(rowSelection),
    defaultIcon: Boolean(rawExpandable),
    labels,
    toggleLabel: props.expandToggleLabel,
    toggleTestId: props.expandToggleTestId,
    placement: props.expandPlacement,
    childIndent: props.childIndent,
    rowKey,
  });
  const selection = selectionWidthOf(rowSelection);
  // 用户拖过的列宽压过列宽预算:宽度是用户定的,超出就横向滚动,不再提示。
  const overflowing = useWidthBudget(rootRef, { testId, columns: tree.columns, selection, active: !cards, budget: columnWidthBudget(layout.sized, props.widthBudget) });
  const summary = useTableSummary({ host: props.summary, columns: tree.columns, totals: page?.totals, pageTotals: page?.pageTotals, labels, selection: Boolean(rowSelection), expandable: tree.expandable, testId, rows: items, total: pageTotalOf(page) });
  const onRow = useTableOnRow<T>({ onRow: props.onRow, withRowMotion: motion.withRowMotion, toggleOnRowClick, expandable, activation });
  const onChange = useDataTableChange<T>(query, columns, () => setViewTick((n) => n + 1));
  const pagination = useServerPager(page, query, labels.pageSize, props);
  // 已有行时的加载是刷新:行留在原地调暗 + 顶边进度条,antd 的转圈遮罩只留给首次加载。
  // 页码越界、正在拉回末页时同样算加载(不先画一帧「暂无数据」)。
  const rows = motion.rows;
  const loading = load.loading || clamping;
  const { refreshing, spinner } = loadState({ loading, refreshing: load.refreshing }, rows.length);
  const viewKey = useDataTableViewKey(query.query, viewTick, cards, filterViewKey(tree.columns));
  const firstLoadSpin = useFirstLoadSpin(spinner);
  const cardsExpand = useMemo(() => cardsExpandable(expandable, toggleOnRowClick), [expandable, toggleOnRowClick]);
  const locale = useTableLocale(props.empty, labels, testId, spinner);
  // 列选项 `merge`:行由服务端排好、已是当前页,只补上表头的本地筛选 / 排序(若有)。
  const mergedColumns = useMergedColumns<T>({ columns: tree.columns, rows, sort: query.query.sort, pager: null, off: mergeBlocked({ cards, virtualHeight: virtual.height, expandable: rawExpandable, sortable: props.sortable, sorted: query.query.sort !== null }) });
  if (cards) {
    return (
      <>
        {layout.toolbar}
        {sorting.wrap(<DataTableCards<T> {...props} expandable={cardsExpand} columns={allColumns} page={page} loading={loading} refreshing={load.refreshing} />)}
      </>
    );
  }
  const { scroll, tableLayout } = layout.scrollOf(props.scroll, tree.columns, selection, virtual.height, overflowing);
  return (
    <div ref={rootRef} className={withCellPadClass(virtualRootClassName(tableRootClassName(props.scrollShadow, layout.sized, overflowing), virtual), props.cellPaddingInline)} style={cellPadStyle} data-test-id={testId} data-part="table-root" data-overflow-x={overflowAttrOf(overflowing)}>
      {layout.toolbar}
      <VirtualFrame layout={virtual}>
        <RefreshFrame testId={testId} refreshing={refreshing}>
          {sorting.wrap(
            <TableExpandMotion containerRef={rootRef} mode="table" expandedKeys={expandedKeys} rows={rows} rowKey={rowKey as TableProps<object>["rowKey"]} childrenColumnName={exp.childrenColumnName} hasDetail={exp.hasDetail} viewKey={viewKey} disabled={virtual.height !== undefined} loading={loading || refreshing} scrollY={Boolean(scroll?.y)}>
              <Table<T>
                sortDirections={SORT_DIRECTIONS_FLIP}
                {...props.antdProps}
                {...tableLayoutProps(tableLayout)}
                {...virtualTableProps(virtual.height)}
                components={layout.components(sorting.components)}
                size={tableSizeOf(densityOrContext(props.density, context.density))}
                scroll={scroll}
                sticky={props.sticky}
                summary={summary}
                rowKey={rowKey}
                loading={firstLoadSpin}
                columns={mergedColumns}
                dataSource={rows as T[]}
                rowSelection={rowSelection}
                expandable={tree.expandable}
                rowClassName={rowClassName}
                onRow={onRow}
                locale={locale}
                pagination={pagination}
                onChange={onChange}
              />
            </TableExpandMotion>,
          )}
        </RefreshFrame>
      </VirtualFrame>
    </div>
  );
}

function useDataTableViewKey(q: TableQuery["query"], tick: number, cards: boolean, filters: string): string {
  return useMemo(() => JSON.stringify([q.page, q.pageSize, q.sort, q.filters, tick, cards, filters]), [q.page, q.pageSize, q.sort, q.filters, tick, cards, filters]);
}

/** antd `onChange` → 一个查询 patch;身份恒定,调用时读最新的 `query`。 */
function useDataTableChange<T>(query: TableQuery, columns: ColumnsType<T>, bumpView: () => void): TableOnChange<T> {
  const handler: TableOnChange<T> = (nextPagination, filters, sorter, extra) => {
    if (isViewAction(extra.action)) bumpView();
    // 受控检索列的关键词归宿主,不随别的筛选写进查询 / URL。
    const patch = changePatch(query, nextPagination, withoutControlledSearch(columns, filters), sorter, extra);
    if (patch) query.apply(patch);
  };
  return useStableHandler(handler);
}

/** 服务端分页器:页码 / 页大小 / 总数 + 共用外观(`tablePager`),宿主的 `pagination` 覆盖在最后;按输入记忆化。 */
function useServerPager<T extends object>(
  page: Page<T> | null,
  query: TableQuery,
  pageSizeLabel: string,
  { pageSizeOptions, pagination }: Pick<DataTableBaseProps<T>, "pageSizeOptions" | "pagination">,
): TablePaginationConfig {
  const { current, pageSize, total } = serverPagerState(page, query);
  return useMemo(
    () => ({ ...tablePager({ current, pageSize, total, pageSizeLabel, pageSizeOptions }), ...pagination }),
    [current, pageSize, total, pageSizeLabel, pageSizeOptions, pagination],
  );
}

/** Last page implied by the total (an empty table still has page 1). */
function lastPageOf<T extends object>(page: Page<T> | null): number | null {
  if (!page) return null;
  const pageSize = page.pageSize > 0 ? page.pageSize : DEFAULT_PAGE_SIZE;
  return Math.max(1, Math.ceil(page.total / pageSize));
}

/**
 * Pull an out-of-range page back to the last one.
 *
 * Filtering and sorting already return to page 1, so an out-of-range page can
 * only come from outside — an old `?page=99` bookmark, a shared link, or the
 * last row on the last page being deleted. The verdict is computed during
 * render (returned as `true` while the page is out of range) so the table shows
 * its loading state instead of painting an empty page under a pager stuck on
 * page 99; the query write itself happens in an effect (it updates the router,
 * i.e. another component's state). Corrected once per `page / lastPage` pair so
 * it cannot ping-pong with the router, while a later, different bad page is
 * still corrected.
 */
function useClampedPage<T extends object>(page: Page<T> | null, query: TableQuery): boolean {
  const lastPage = lastPageOf(page);
  const current = query.query.page;
  const outOfRange = lastPage !== null && current > lastPage;
  const clamped = useRef<string | null>(null);
  const setPage = query.setPage;
  useEffect(() => {
    if (!outOfRange || lastPage === null) {
      clamped.current = null;
      return;
    }
    const attempt = `${current}:${lastPage}`;
    if (clamped.current === attempt) return;
    clamped.current = attempt;
    setPage(lastPage);
  }, [outOfRange, current, lastPage, setPage]);
  return outOfRange;
}

/**
 * One antd `onChange` → one query patch.
 *
 * The three actions are mutually exclusive: paging only touches page / page
 * size, a filter action carries every filtered column at once (so one patch is
 * enough and the router is written once), and sorting reads only the column
 * currently in effect — the third header click flips the direction instead of
 * clearing (see `sorterSort`).
 */
export function changePatch<T>(
  query: TableQuery,
  pagination: TablePaginationConfig,
  filters: Record<string, FilterValue | null>,
  sorter: SorterResult<T> | SorterResult<T>[],
  extra: TableCurrentDataSource<T>,
): TableQueryPatch | null {
  if (extra.action === "paginate") {
    const pageSize = pagination.pageSize ?? query.query.pageSize;
    if (pageSize !== query.query.pageSize) return { pageSize, page: 1 };
    return { page: pagination.current ?? 1 };
  }
  if (extra.action === "filter") return { filters: filterPatch(filters) };
  if (extra.action === "sort") return { sort: sorterSort(sorter, query.query.sort) };
  return null;
}

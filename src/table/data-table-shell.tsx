"use client";

/**
 * DataTableShell — the EasyUI boundary wrapper around antd Table/Pagination.
 *
 * Contract:
 *   - Server-side pagination: the `pagination` prop mirrors the standard
 *     response envelope (`page` starts at 1);
 *   - Sort changes are emitted as a `key:asc|desc` comma-joined string
 *     (matching the x-conventions `sort` query parameter; the backend owns
 *     the field whitelist). The key is the same one `DataTable` / `parseSort`
 *     use (`sortKeyFrom`: `dataIndex` first, paths joined with `.`, then the
 *     column `key`), and the third header click flips the direction like the
 *     other tables (a column's own `sortDirections` still wins);
 *   - Host pages provide columns/dataSource/pagination + callbacks and never
 *     touch the rest of antd Table's global behaviour directly (loading
 *     skeleton and empty-state copy are normalised here).
 *
 * antd is an **optional peer** of this package: import this module via the
 * dedicated `@easy-enterprise/ui/table` entry so antd-less hosts stay clean.
 */
import { Empty, Table, type TableProps } from "antd";
import type { ColumnsType } from "antd/es/table";
import type { FilterValue } from "antd/es/table/interface";
import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useExpandLayout, type ExpandPlacement } from "./data-table-expand-column";
import { tablePager } from "./data-table-pager";
import { SORT_DIRECTIONS_FLIP, sorterSortString } from "./data-table-sort";
import { useStableHandler, useTableOnRow } from "./data-table-wiring";
import { passOnRow } from "./row-motion-prop";
import { RefreshFrame, emptyWhileLoading, loadState, loadingOn, useFirstLoadSpin } from "./data-table-refresh";
import { useRowActivation, type RowActivationOptions } from "./row-activation";
import type { ColumnSettingsLabels } from "./column-settings-labels";
import { useColumnLayout, type TableColumnLayoutProps } from "./table-column-layout";
import type { UiLocale } from "../label-locale";
import { useSplitExpandable, type TableExpandable } from "./table-expandable";
import { filterViewKey, TableExpandMotion, useTableExpandedKeys } from "./table-expand-motion";
import { useMeasureSafeComponents } from "./table-measure";
import { OVERFLOW_TABLE_CLASS, SIZED_TABLE_CLASS } from "./table-scroll";
import { autoVirtualBlocked, resolveVirtual, useTableVirtual, virtualRootClassName, VirtualFrame, type TableVirtual } from "./table-virtual";
import type { TableColumns } from "./table-column-types";
import { useTableLabels } from "./use-table-labels";
import {
  antdComponentsOf,
  columnsOrNone,
  columnWidthBudget,
  expandColumnsOf,
  fallbackTestId,
  loadingWithoutRefresh,
  overflowAttrOf,
  rowCountOf,
  tableLayoutProps,
  useColumnDividers,
  useRowDivider,
  virtualTableProps,
  type TableDividerProps,
} from "./table-antd-layout";
import { useWidthBudget } from "./use-width-budget";
import { selectionWidthOf, type WidthBudget } from "./width-budget";
import { BUTTON_LABEL_CAP_CLASS } from "../primitives/button-classes";

/**
 * 表格根节点的作用域类:`table.css` 里的滚动渐隐、固定列边缘阴影只在它下面生效,
 * 不会波及宿主页面上别的 antd Table。
 */
export const TABLE_ROOT_CLASS = "eui-table";

/** `scrollShadow={false}` 时根节点加的修饰类:`table.css` 据此关掉容器两侧的滚动渐隐。 */
const TABLE_FLAT_EDGE_CLASS = "eui-table--flat-edges";

/**
 * 根节点的类名。滚动状态由 antd 自己维护(`.ant-table-fix-start|end-shadow-show`),
 * 这里只决定要不要那层加强的渐隐;当 `useWidthBudget` 测出列宽合计超出容器(`overflow = true`)时追加 `OVERFLOW_TABLE_CLASS`,
 * 让横向滚动条与右固定列边缘阴影立即可见。`sized` = 有用户列宽(`useColumnLayout().sized`):表格不撑满容器(见 `table-scroll.ts`)。
 */
export function tableRootClassName(scrollShadow: boolean | undefined, sized = false, overflow = false): string {
  const scope = scrollShadow === false ? `${TABLE_ROOT_CLASS} ${TABLE_FLAT_EDGE_CLASS}` : TABLE_ROOT_CLASS;
  // 单元格里的按钮(操作列)文字封顶 12em 再省略;按钮盒本身不限宽,见 button-classes.ts。
  const base = `${scope} ${BUTTON_LABEL_CAP_CLASS}`;
  const withSized = sized ? `${base} ${SIZED_TABLE_CLASS}` : base;
  return overflow ? `${withSized} ${OVERFLOW_TABLE_CLASS}` : withSized;
}

/** `cellPaddingInline` 生效时根节点加的修饰类:`table.css` 据此把中间单元格的水平内边距改成 `--eui-cell-pad`。 */
export const TABLE_CELL_PAD_CLASS = "eui-table--cell-pad";

/** 根节点上承载 `cellPaddingInline` 的 CSS 变量名(px 值)。 */
export const TABLE_CELL_PAD_VAR = "--eui-cell-pad";

/**
 * 四张表格(DensityTable / DataTable / ClientTable / DataTableShell)共用的单元格水平内边距属性。
 */
export interface TableCellPaddingProps {
  /**
   * 单元格水平内边距(px),只改**中间**单元格(缺省 antd 的 8px);首 / 末数据列外侧仍是表格边距
   * (`--eui-table-edge`,常规 16、紧凑 12),勾选 / 展开 / 拖动 / 排序窄列不变。
   * 密集矩阵(日历格、按天统计)用它收窄格子,**不要**在列的 `onCell` / `onHeaderCell` 里返回 `padding*` 内联样式 ——
   * 内联样式压过表格边距,首列文字会贴到卡片边(`easy-ui/no-cell-padding-style`)。
   * 不给(或不是 ≥ 0 的有限数)时表格渲染与以前完全相同。
   */
  cellPaddingInline?: number;
}

/** 合法的 `cellPaddingInline`(≥ 0 的有限数),否则 undefined。 */
function cellPadOf(cellPaddingInline: number | undefined): number | undefined {
  return typeof cellPaddingInline === "number" && Number.isFinite(cellPaddingInline) && cellPaddingInline >= 0 ? cellPaddingInline : undefined;
}

/** 根节点类名追加 `cellPaddingInline` 的修饰类(没给时原样返回)。 */
export function withCellPadClass(className: string, cellPaddingInline: number | undefined): string {
  return cellPadOf(cellPaddingInline) === undefined ? className : `${className} ${TABLE_CELL_PAD_CLASS}`;
}

/**
 * 根节点 style:`--eui-cell-pad`。没给 `cellPaddingInline` 时返回 `undefined`。
 */
export function useCellPadStyle(cellPaddingInline: number | undefined): CSSProperties | undefined {
  const pad = cellPadOf(cellPaddingInline);
  return useMemo(() => (pad === undefined ? undefined : ({ [TABLE_CELL_PAD_VAR]: `${pad}px` } as CSSProperties)), [pad]);
}

/**
 * Standard pagination envelope. `totalPages` is accepted (hosts usually pass
 * the envelope through verbatim) but derived state is never read from it.
 */
export interface DataTablePagination {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages?: number;
}

/**
 * antd `Table` 的逃生口(`antdProps`):EasyUI 不接管的那些属性(`bordered`、`title`、`footer`、`components`、
 * `tableLayout`、`showHeader`、`getPopupContainer`……)原样转给表格。虚拟滚动用表格上的 `virtual` 属性。
 * EasyUI 自己管的属性不在其中,要改它们用组件上的同名属性。
 */
export type TableAntdProps<T> = Omit<
  TableProps<T>,
  | "columns"
  | "dataSource"
  | "rowKey"
  | "loading"
  | "pagination"
  | "onChange"
  | "locale"
  | "rowSelection"
  | "expandable"
  | "expandRowByClick"
  | "rowClassName"
  | "onRow"
  | "size"
  | "scroll"
  | "sticky"
  | "summary"
  | "virtual"
>;

/** antd's filter result → `{ param: values[] }`; an unselected column gets `[]`, which clears it. */
export function filterPatch(filters: Record<string, FilterValue | null>): Record<string, string[]> {
  const patch: Record<string, string[]> = {};
  for (const [key, values] of Object.entries(filters)) {
    patch[key] = (values ?? []).map((value) => String(value));
  }
  return patch;
}

export interface DataTableShellProps<RecordType extends object>
  extends Pick<
      TableProps<RecordType>,
      | "dataSource"
      | "rowKey"
      | "loading"
      | "size"
      | "scroll"
      | "rowSelection"
      | "onRow"
      | "rowClassName"
      | "summary"
      | "sticky"
    >,
    RowActivationOptions<RecordType>,
    TableColumnLayoutProps,
    TableCellPaddingProps,
    TableDividerProps<RecordType> {
  /**
   * 列定义:antd `ColumnsType<T>` 或 EasyUI `TableColumns<T>`(可写 `divider` 等 EasyUI 列选项,列组同样);
   * 不给 = 列用 `<Table.Column>` JSX 子元素写。
   */
  columns?: TableColumns<RecordType>;
  /** 列设置 / 列宽拖柄的文案(与 `DataTable` 的 `labels.columnSettings` 同形)。 */
  labels?: { columnSettings?: Partial<ColumnSettingsLabels> };
  /** 列设置文案的语言;缺省跟随 `UiLocaleProvider`。 */
  locale?: UiLocale;
  /**
   * antd 的可展开 / 树形配置;展开 / 收起动效由表格内置驱动(无额外状态)。
   * EasyUI 箭头配 `expandedRowRender` 时箭头画进首个数据格,没有 antd 的独立展开列。
   */
  expandable?: TableExpandable<RecordType>;
  /** Envelope pagination; omit to disable paging (e.g. small inline tables; above `AUTO_VIRTUAL_ROWS` rows the table then scrolls virtually, see `virtual`). */
  pagination?: DataTablePagination;
  onPageChange?: (page: number, pageSize: number) => void;
  /**
   * Sort change → `key:asc,key2:desc` (x-conventions; the backend owns the
   * field whitelist; each segment reads back with `parseSort`). Header clicks
   * cycle ascending ↔ descending; `null` only comes from a column whose own
   * `sortDirections` ends in "cleared".
   */
  onSortChange?: (sort: string | null) => void;
  /**
   * 表头检索 / 筛选改动,与 `DataTable` / `ClientTable` 同一口径:一次给出全部筛选列 `{ param: values[] }`,
   * 被清空的列是 `[]`。
   *
   * Filtering is always **server-side**: the host page writes the callback
   * result into its own URL state, and the URL state drives the API query.
   * Columns must set a controlled `filteredValue`, otherwise back/forward and
   * deep links drift out of sync with the header UI. Columns bound to a
   * single-value query parameter should set `filterMultiple: false`.
   */
  onFilters?: (filters: Record<string, string[]>) => void;
  /** 空数据时的节点(与 DataTable / ClientTable 同名);不给时用 antd 主题里的空状态。 */
  empty?: ReactNode;
  /**
   * 横向滚动时两侧的边缘渐隐(有内容被藏住的那一侧才显示),默认 `true`。
   * 显示时机跟随 antd 自己的滚动状态类,`table.css` 只加强它;`false` 关掉容器两侧的渐隐。
   */
  scrollShadow?: boolean;
  /**
   * 树形行的展开箭头放哪(默认 `"inline"`):`"column"` 把箭头放进首列前的 32px 窄列,名称列齐左、
   * 不留占位,子行内容按层级缩进 `childIndent`。只对 EasyUI 箭头生效,
   * antd 自带箭头与 `expandedRowRender` 不受影响;`columns` 用 JSX 子元素写时退回 inline。
   * 「有没有父行」一旦为真就在这个表格实例里保持:翻到全是独立行的一页,箭头列照样留着、列位置不变。
   * 多出的是首列前的一列:`Table.Summary.Cell index` 要按含箭头列计(原来的 `n` 写成 `n + 1`,
   * 或开头补一个空 `Summary.Cell`,key 可用 `EXPAND_COLUMN_KEY`);列一律给 `key` 或 `dataIndex`
   * (antd 对两者都没有的列按位置认列,插列后非受控排序 / 筛选会对错列)。
   */
  expandPlacement?: ExpandPlacement;
  /** `expandPlacement="column"` 时子行内容每级缩进(px),默认 16。 */
  childIndent?: number;
  /**
   * 列宽预算,与 `DataTable` 同一套:定宽列合计超出根节点宽度时开发期提示一次 / 调 `onOverflow`。
   * 缺省跟随 `TableWidthBudgetProvider`;`false` 关闭。
   */
  widthBudget?: WidthBudget | false;
  /** antd `Table` 的其余属性(见 `TableAntdProps`)。 */
  antdProps?: TableAntdProps<RecordType>;
  /**
   * 虚拟滚动,与 `DataTable` 同一套:`{ height }` = 表体固定高度(px),`true` = 填满父容器(父容器要有确定高度)。
   * `scroll.x` = 列宽之和、`scroll.y` = 表体高度(宿主 `scroll` 的 x / y 被替换);表头测宽行静默化与单元格溢出 `title` 不生效。
   * 不给时自动:不分页(没有 `pagination`)且行数 > `AUTO_VIRTUAL_ROWS`(200),又没用 `expandable` / `antdProps.components` /
   * `summary`、`rowKey` 是字段名(或缺省;函数 `rowKey` 不自动,要虚拟就显式给),就按 `true` 打开;`false` 明确不要。
   * 强制打开时 `summary` 要直接返回 `<Table.Summary fixed="bottom">`(普通合计行在虚拟表体里被 antd 丢掉),
   * `rowKey` 只按记录取 key(虚拟列表调 `rowKey(record)` 不带序号)。
   */
  virtual?: TableVirtual;
  /** 根节点 test id(→ `data-test-id`)。 */
  testId?: string;
}

/** 信封分页 → antd 分页器(与 `DataTable` 同一份外观,`tablePager`)。 */
function useShellPagination(
  pagination: DataTablePagination | undefined,
  onPageChange: DataTableShellProps<object>["onPageChange"],
  pageSizeLabel: string,
): TableProps<object>["pagination"] {
  const onChange = useStableHandler((page: number, pageSize: number) => onPageChange?.(page, pageSize));
  const { page, pageSize, totalItems } = pagination ?? {};
  const paged = pagination !== undefined;
  return useMemo(() => {
    if (!paged) return false;
    return { ...tablePager({ current: page ?? 1, pageSize: pageSize ?? 0, total: totalItems, pageSizeLabel }), onChange };
  }, [paged, page, pageSize, totalItems, pageSizeLabel, onChange]);
}

// 首次加载期间(含遮罩出现前的延迟)连 antd 缺省空态也要藏起来,占位同高;加载结束后交还 antd 缺省。
const DEFAULT_EMPTY = <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />;

function emptyLocale(empty: ReactNode, spinner: boolean): TableProps<object>["locale"] {
  if (empty !== undefined) return { emptyText: emptyWhileLoading(empty, spinner) };
  return spinner ? { emptyText: emptyWhileLoading(DEFAULT_EMPTY, true) } : undefined;
}

function columnSettingsLabels(labels: DataTableShellProps<object>["labels"]): Partial<ColumnSettingsLabels> | undefined {
  return labels?.columnSettings;
}

function useShellTableChange<T extends object>(
  onFilters: DataTableShellProps<T>["onFilters"],
  onSortChange: DataTableShellProps<T>["onSortChange"],
  bumpView: () => void,
): NonNullable<TableProps<T>["onChange"]> {
  const handler: NonNullable<TableProps<T>["onChange"]> = (_pagination, filters, sorter, extra) => {
    if (extra.action === "filter" || extra.action === "sort") bumpView();
    // Paging has its own onChange (above); only sort/filter actions are
    // handled here so page turns never re-emit the same sort/filter
    // (which would mean redundant history entries and requests).
    if (extra.action === "filter") {
      onFilters?.(filterPatch(filters));
      return;
    }
    if (extra.action === "sort") onSortChange?.(sorterSortString(sorter));
  };
  return useStableHandler(handler);
}

const NO_COLUMNS: never[] = [];

function shellInitialPager(pagination: DataTablePagination | undefined) {
  return pagination ? { page: pagination.page, pageSize: pagination.pageSize, total: pagination.totalItems } : null;
}

function shellViewKey<T>(pagination: DataTablePagination | undefined, tick: number, columns: ColumnsType<T> | undefined): string {
  return `${pagination?.page ?? ""}:${pagination?.pageSize ?? ""}:${tick}:${filterViewKey(columns)}`;
}

export function DataTableShell<RecordType extends object>({
  labels,
  locale,
  columnSettings,
  columnState,
  onColumnStateChange,
  columnStorageKey,
  resizableColumns,
  pagination,
  onPageChange,
  onSortChange,
  onFilters,
  empty,
  scrollShadow,
  cellPaddingInline,
  rowDivider,
  scroll,
  expandPlacement,
  childIndent,
  widthBudget,
  antdProps,
  virtual: virtualProp,
  rowHref,
  onRowActivate,
  onRow,
  testId,
  expandable: expandableProp,
  columns: hostColumns,
  ...tableProps
}: DataTableShellProps<RecordType>) {
  const budgetId = fallbackTestId(testId, "table");
  const rootRef = useRef<HTMLDivElement>(null);
  const { expandable: rawExpandable, toggleOnRowClick } = useSplitExpandable(expandableProp);
  const exp = useTableExpandedKeys(rawExpandable, tableProps.dataSource, tableProps.rowKey, { antdProps, columns: hostColumns, pager: shellInitialPager(pagination) });
  const expandable = exp.expandable;
  const [viewTick, setViewTick] = useState(0);
  // 已有行时的加载是刷新:行留在原地调暗 + 顶边进度条,antd 遮罩只留给首次加载(同 DataTable)。
  const { refreshing, spinner } = loadState({ loading: loadingOn(tableProps.loading) }, rowCountOf(tableProps.dataSource));
  // 首次加载遮罩按 skeletonDelayMs 延迟出现(快速加载不闪);宿主自带的 SpinProps.delay 优先。
  const spinLoading = useFirstLoadSpin(loadingWithoutRefresh(refreshing, tableProps.loading));
  const activation = useRowActivation<RecordType>({ rowHref, onRowActivate });
  // 树形行(EasyUI 箭头):当前数据有父行时首列内容包成悬挂缩进;
  // 一行父行都没有就拿掉箭头,首列齐左。不补默认箭头(壳子历来用 antd 自带箭头)。
  // 列用 `<Table.Column>` JSX 子元素写(`columns` 不给)时不包内容,见 useExpandTree。
  // 列设置 / 列宽(与 DataTable 同一套);`columns` 用 JSX 子元素写时不接管。
  // 列选项 `divider` → 格子类(见 table-antd-layout.ts),在列设置 / 展开布局之前落好。
  // EasyUI 列类型 → antd 列类型(超集到子集,不用断言)。
  const antdColumns: ColumnsType<RecordType> | undefined = hostColumns;
  const dividedColumns = useColumnDividers(antdColumns);
  const virtualMode = resolveVirtual({ virtual: virtualProp, paged: pagination !== undefined, rowCount: rowCountOf(tableProps.dataSource), unsupported: autoVirtualBlocked({ expandable: expandableProp, antdProps, jsxColumns: hostColumns === undefined, summary: tableProps.summary, rowKey: tableProps.rowKey }) });
  const layout = useColumnLayout<RecordType>({
    columns: columnsOrNone(dividedColumns, NO_COLUMNS),
    testId,
    labels: columnSettingsLabels(labels),
    locale,
    columnSettings,
    columnState,
    onColumnStateChange,
    columnStorageKey,
    resizableColumns,
    virtual: Boolean(virtualMode),
    // 壳子不支持数据列 `fit` / `grow`,只给 `actionsColumn` 实测(有用户列宽时照样量)。
    fit: { rootRef, active: false, actionsActive: true, reserved: 0, triggers: [tableProps.dataSource, cellPaddingInline] },
  });
  const tree = useExpandLayout<RecordType>({
    columns: expandColumnsOf(dividedColumns, layout.columns),
    expandable,
    rows: tableProps.dataSource,
    selection: Boolean(tableProps.rowSelection),
    defaultIcon: false,
    placement: expandPlacement,
    childIndent,
    rowKey: tableProps.rowKey,
  });
  const virtual = useTableVirtual(virtualMode, undefined);
  const selection = selectionWidthOf(tableProps.rowSelection);
  // 用户拖过的列宽压过列宽预算(同 DataTable)。
  const overflowing = useWidthBudget(rootRef, { testId: budgetId, columns: tree.columns, selection, active: true, budget: columnWidthBudget(layout.sized, widthBudget) });
  // 测宽行里的表头副本不带 testId / 可交互部件(见 table-measure);宿主的 `components` 只经 `antdProps` 传入。
  const components = layout.components(useMeasureSafeComponents(antdComponentsOf(antdProps), virtual.height === undefined));
  const { scroll: scrollConfig, tableLayout } = layout.scrollOf(scroll, tree.columns, selection, virtual.height, overflowing);
  const rowProps = useTableOnRow<RecordType>({ onRow, withRowMotion: passOnRow, toggleOnRowClick, expandable, activation });
  const { pageSize: pageSizeLabel } = useTableLabels(undefined, locale);
  const pager = useShellPagination(pagination, onPageChange, pageSizeLabel);
  const onChange = useShellTableChange<RecordType>(onFilters, onSortChange, () => setViewTick((n) => n + 1));
  const viewKey = shellViewKey(pagination, viewTick, tree.columns);
  const tableLocaleConfig = useMemo(() => emptyLocale(empty, spinner), [empty, spinner]);
  const cellPadStyle = useCellPadStyle(cellPaddingInline);
  const rowClassName = useRowDivider(tableProps.rowClassName, rowDivider);
  return (
    <div ref={rootRef} className={withCellPadClass(virtualRootClassName(tableRootClassName(scrollShadow, layout.sized, overflowing), virtual), cellPaddingInline)} style={cellPadStyle} data-test-id={testId} data-part="table-root" data-overflow-x={overflowAttrOf(overflowing)}>
      {layout.toolbar}
      <VirtualFrame layout={virtual}>
        <RefreshFrame testId={budgetId} refreshing={refreshing}>
          <TableExpandMotion
            containerRef={rootRef}
            mode="table"
            expandedKeys={exp.expandedKeys}
            rows={tableProps.dataSource ?? NO_COLUMNS}
            rowKey={tableProps.rowKey as TableProps<object>["rowKey"]}
            childrenColumnName={exp.childrenColumnName}
            hasDetail={exp.hasDetail}
            viewKey={viewKey}
            disabled={virtual.height !== undefined}
            loading={loadingOn(tableProps.loading)}
            scrollY={Boolean(scrollConfig?.y)}
          >
            <Table<RecordType>
              sortDirections={SORT_DIRECTIONS_FLIP}
              {...antdProps}
              {...tableProps}
              {...tableLayoutProps(tableLayout)}
              {...virtualTableProps(virtual.height)}
              components={components}
              columns={tree.columns}
              expandable={tree.expandable}
              onRow={rowProps}
              rowClassName={rowClassName}
              // 不给 scroll 时与 DataTable 同一条规矩:列保持宽度、窄屏横向滚动,固定列才不会压住内容。
              scroll={scrollConfig}
              loading={spinLoading}
              locale={tableLocaleConfig}
              pagination={pager}
              onChange={onChange}
            />
          </TableExpandMotion>
        </RefreshFrame>
      </VirtualFrame>
    </div>
  );
}

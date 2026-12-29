/**
 * EasyUI table kit — the antd-backed list-table conventions.
 *
 * antd is an **optional peer** of this package, so the table lives behind its
 * own entry point instead of the main barrel: hosts without antd never load it.
 * Consume via
 *
 *   import { DataTable, useLocalTableQuery, searchColumn } from "@easy-enterprise/ui/table";
 *
 * and import `@easy-enterprise/ui/table.css` once from the host stylesheet
 * (next to theme.css) for the header-nowrap rule and the tree-row animations.
 *
 * Three layers, pick what you need:
 *   - `DataTable` / `ClientTable` — the conventions (size, scroll, labels,
 *     pagination, empty state, actions column) on top of antd Table;
 *   - `DataTableShell` — the lower-level boundary, for hosts that want a
 *     multi-column sort string or their own pagination chrome;
 *   - the query functions + column decorators, usable with either;
 *   - the person / pinyin matcher for in-memory lists lives in
 *     `@easy-enterprise/ui/search` (`matchesChineseQuery`).
 *
 * The antd `ConfigProvider` that themes all of this is a separate entry:
 * `@easy-enterprise/ui/antd`.
 */

export {
  DataTableShell,
  type DataTableShellProps,
  type DataTablePagination,
  type TableAntdProps,
  type TableCellPaddingProps,
} from "./data-table-shell";
export { COLUMN_DIVIDER_CLASS, ROW_DIVIDER_CLASS, columnDividerClassName, type ColumnDivider, type RowDivider, type TableDividerProps } from "./table-antd-layout";
export { useRowActivation, withRowActivation, mergeRowProps, ROW_ACTIVATABLE_CLASS, ROW_INTERACTIVE_SELECTOR, type RowActivation, type RowActivationOptions, type RowActivateEvent, type RowElementProps } from "./row-activation";
export { useCardsMode, type TableMobileMode } from "./table-cards-mode";
export { useRowPrefetch, ROW_PREFETCH_DWELL_MS } from "./use-row-prefetch";
export type { TableExpandable } from "./table-expandable";
// antd Table 类型原样再导出,宿主写列 / 展开配置不必单独 import antd(`TableProps` 即 antd 的表格属性,与本库 `DataTable` 的属性无关)。
export type { ColumnGroupType, ColumnsType, ColumnType, TableProps } from "antd/es/table";
export type { ExpandableConfig } from "antd/es/table/interface";

// 查询状态、列预设与列装饰器、日期区间列。
export * from "./query-exports";
// 控件格标记:按钮组 / 编辑器所在列不被 table.css 裁剪(`actionsColumn` 已带)。
export { withControls } from "./cell-controls";

export { measureSafeComponents, useInTableMeasureRow } from "./table-measure";

export {
  DEFAULT_TABLE_DENSITY,
  TableDensityProvider,
  tableSizeOf,
  useTableDensity,
  type TableDensity,
  type TableDensityProviderProps,
  type TableDensityValue,
} from "./table-density";
export { TableDefaultsProvider, useTableDefaults, DEFAULT_TABLE_DEFAULTS, type TableDefaults, type TableDefaultsProviderProps } from "../table-defaults";

// `summary` 汇总行的 antd `Table.Summary` / `.Row` / `.Cell` 原样再导出。
export { TableSummary, TableSummaryCell, TableSummaryRow } from "./table-summary";

export {
  TableCards,
  DEFAULT_TABLE_CARDS_LABELS,
  type TableCardsLabels,
  type TableCardsPagination,
  type TableCardsProps,
} from "./table-cards";
export type { TableSortStateProps } from "./table-sort-state";
export type { TableTotalLabels } from "./table-labels";
export { sumDecimals } from "./table-decimal";

export { filterPatch } from "./data-table-shell";
export { sorterSort } from "./data-table-sort";
export type { DataTableActions } from "./data-table-actions";
export {
  DataTable,
  changePatch,
  type DataTableBaseProps,
  type DataTableLabels,
  type DataTableProps,
  type DataTableSource,
} from "./data-table";

export {
  ClientTable,
  type ClientTableBaseProps,
  type ClientTableProps,
  type ClientTablePagination,
  type ClientTableSource,
} from "./client-table";

// 表格的 `state` 属性:直接交 `useAsyncData` 的结果(取 data / loading / refreshing)。
export type { TableAsyncState } from "./data-table-refresh";

export * from "./tree-motion-exports";

// 列设置(显隐 / 顺序 / 重置)与表头列宽拖柄(列 `resizable`);列状态 `columnState` 受控或按 `columnStorageKey` 存本地。
export { ColumnSettings, type ColumnSettingsProps } from "./column-settings";
export { COLUMN_SETTINGS_LABEL_CATALOG, type ColumnSettingsLabels } from "./column-settings-labels";
export { EMPTY_COLUMN_STATE, headerMinWidthOf, minWidthOf, resizeFloorOf, type ColumnState } from "./column-state";
export { useColumnState, type ColumnStateApi, type TableColumnStateProps, type UseColumnStateOptions } from "./use-column-state";
// 全应用列缺省:外壳挂一次 —— 所有表格可拖宽(`resizable`)、列状态存宿主存储(`store`,如账号偏好)、自动键 `${scope}|${testId}`。
export { TableColumnDefaultsProvider, useTableColumnDefaults, type ColumnStateStore, type TableColumnDefaults } from "./table-column-defaults";
// 列设置按钮放进筛选行(FilterBar trailing 最后):钩子的返回值交给表格 `columnSettings`,`trigger` 放 trailing。
export { useColumnSettings, type ColumnSettingsHandle, type UseColumnSettingsOptions } from "./use-column-settings";
export type { TableColumnLayoutProps } from "./table-column-layout";

// 虚拟滚动(三张表格的 `virtual`):`{ height }` 固定表体高度,`true` 填满父容器;不分页且行数 > `AUTO_VIRTUAL_ROWS` 时自动打开。
export { AUTO_VIRTUAL_ROWS, VIRTUAL_FALLBACK_HEIGHT, type TableVirtual, type TableVirtualConfig } from "./table-virtual";
// 列选项 `merge`(相邻同值合并成一格)的键类型。
export type { ColumnMerge } from "./table-merge";

// 行拖拽排序(`ClientTable` / `DataTable` 的 `sortable`):配置类型、拖柄列 key / 宽度、按 onReorder 算新顺序的工具与文案类型。
export { SORT_COLUMN_KEY, SORT_COLUMN_WIDTH, type TableSortable } from "./table-sortable";
export { reorderKeys, type SortPosition, type TableSortLabels } from "./table-sortable-model";
export { DensityTable, TABLE_CURRENT_ROW_CLASS, type DensityTableColumnProps, type DensityTableProps } from "./density-table";
// 框选(类 Excel)单元格的外轮廓:按下标算哪几边是选区外沿,再转成 `onCell` 属性(淡底 + 2px 描边由 table.css 画,颜色令牌 `--easy-range-selection`)。
export {
  RANGE_SELECTION_CELL_CLASS,
  RANGE_SELECTION_EDGES_ATTR,
  rangeSelectionCellProps,
  rangeSelectionEdges,
  type RangeSelectionCellProps,
  type RangeSelectionEdges,
} from "./range-selection";
// 两行单元格(名称 + 淡色次行):次行不参与列宽,放不下单行省略、悬停看全文。
export { RowActionText, type RowActionTextProps } from "./row-action-text";
// 结构化行动作的类型(与 `ListRow actions` 同一契约):操作列 `actions.items` / `actionsColumn(…, { items })` 的返回项。
// 画按钮的 `RowActions` 不导出:操作格只能经 `items` 出按钮,宿主没有自画格子的口子。
export type { RowAction, RowActionSelectEvent } from "./row-actions";
export { StackedCell, type StackedCellProps } from "./stacked-cell";

// 可编辑表格(表单里的明细表):行值在宿主 antd Form 的 Form.List 里,每格编辑器是 FormField;手机逐行编辑面板。
export { EditableTable } from "./editable-table";
// 按内容定宽 / 按权重分余量(`fit` / `grow`):EditableTable 与 ClientTable / DataTable 共用的上限与类型。
export { FIT_MAX_WIDTH, type ColumnFit } from "./width-budget";
export { useEditableTableActions, type EditableTableActions } from "./editable-table-cells";
export { PASTE_REJECT, pasteResult, type PasteContext, type PasteResult } from "./editable-table-paste";
export type {
  EditableColumn,
  EditableColumnFit,
  EditableNamePath,
  EditableSummary,
  EditableTableVariant,
  EditableTableCatalogProps,
  EditableTableListProps,
  EditableTableMode,
  EditableTableProps,
  NewRowAnchor,
} from "./editable-table-types";
export { EDITABLE_TABLE_LABEL_CATALOG, type EditableTableLabels } from "./editable-table-labels";
export { VALUE_KIND_WIDTH, fixedWidthOfKind, minWidthOfKind, type ValueKind, type ValueKindWidth } from "../value-kind";

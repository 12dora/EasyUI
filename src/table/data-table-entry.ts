/**
 * `@easy-enterprise/ui/table/data-table` —— `DataTable`(服务端分页)与 `ClientTable`(内存数据)及其属性类型、
 * 汇总行(`TableSummary` / `TableSummaryRow` / `TableSummaryCell`)。
 *
 * 只加载这两张表格实际用到的模块(含手机卡片、列设置、虚拟滚动),不连带 `EditableTable`、`DensityTable`、树形动效等;
 * 列定义从 `@easy-enterprise/ui/table/columns`、查询状态从 `@easy-enterprise/ui/table/query` 引入。`@easy-enterprise/ui/table` 同名再导出。
 */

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
  type ClientTablePagination,
  type ClientTableProps,
  type ClientTableSource,
} from "./client-table";
export type { DataTableActions } from "./data-table-actions";
export type { RowAction, RowActionSelectEvent } from "./row-actions";
export type { TableAsyncState } from "./data-table-refresh";
export type { TableColumnLayoutProps } from "./table-column-layout";
export { TableColumnDefaultsProvider, type ColumnStateStore, type TableColumnDefaults } from "./table-column-defaults";
export type { TableMobileMode } from "./table-cards-mode";
export type { TableExpandable } from "./table-expandable";
export type { TableVirtual, TableVirtualConfig } from "./table-virtual";
export type { TableSortable } from "./table-sortable";
export type { TableSortStateProps } from "./table-sort-state";
export { TableSummary, TableSummaryCell, TableSummaryRow } from "./table-summary";
export type { TableCellPaddingProps } from "./data-table-shell";
export { columnDividerClassName, type ColumnDivider, type RowDivider, type TableDividerProps } from "./table-antd-layout";
export type { MobileColumnGroup, TableColumn, TableColumns } from "./table-column-types";

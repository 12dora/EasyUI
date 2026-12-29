/**
 * `@easy-enterprise/ui/table/column-defaults` —— 全应用的表格列缺省:`TableColumnDefaultsProvider` / `useTableColumnDefaults`
 * 与列状态类型(`ColumnState` / `ColumnStateStore` / `TableColumnDefaults`)。
 *
 * 单独成入口:宿主外壳挂 Provider、实现账号存储时只连这一个小模块(只依赖 React),不把整个 `./table` 拉进首屏。
 * `@easy-enterprise/ui/table` 同名再导出。
 */

export { TableColumnDefaultsProvider, useTableColumnDefaults, type ColumnStateStore, type TableColumnDefaults } from "./table-column-defaults";
export type { ColumnState } from "./column-state";

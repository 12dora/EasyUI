/**
 * `@easy-enterprise/ui/table/columns` —— 列预设(日期 / 金额 / 数量 / 数值 / 指标 / 状态 / 人员 / 操作)、列装饰器
 * (`searchColumn` / `filterColumn` / `sortColumn` / `withClientSort` / `withEllipsis` ……)与列宽工具。
 *
 * 不加载 antd 与表格组件:宿主的列定义文件从这里引入,测试不必为列定义把整个 `@easy-enterprise/ui/table` 拉进来。
 * 依赖 antd 的列(`dateRangeColumn`、`entityColumn`)仍从 `@easy-enterprise/ui/table` 取;后者同名再导出本入口全部内容。
 */

export {
  COLUMN_WIDTH,
  actionsColumn,
  dateColumn,
  metricColumn,
  moneyColumn,
  numericColumn,
  personColumn,
  quantityColumn,
  statusColumn,
  tagColumnWidth,
  type ActionsColumnBase,
  type ActionsColumnOptions,
  type RowActionsSource,
  type ColumnKind,
  type DateColumnOptions,
  type EmptyPolicy,
  type MetricColumnOptions,
  type MoneyColumnOptions,
  type NumericColumnFormat,
  type NumericColumnOptions,
  type PersonColumnOptions,
  type PersonValue,
  type QuantityColumnOptions,
  type StatusColumnOptions,
  type TagColumnWidthOptions,
} from "./column-presets";
export {
  TABLE_SCROLL,
  clientQueryState,
  clientSearchColumn,
  controlledSearchColumn,
  facetOptions,
  filterColumn,
  searchColumn,
  sortColumn,
  sortOrderFor,
  withClientSort,
  withEllipsis,
  type ClientSearchOptions,
  type ControlledSearchOptions,
  type FilterColumnOptions,
  type HeaderFilterOption,
  type MobileColumn,
  type MobileColumnRole,
  type SearchColumnOptions,
  type TableHeaderLabels,
  type WithEllipsisFit,
  type WithEllipsisOptions,
} from "./table-columns";
// 按内容定宽(列 `fit`)的类型(只导类型:轻入口不为 `FIT_MAX_WIDTH` 多连模块,常量从 `./table` 取)。
export type { ColumnFit } from "./width-budget";
export type { MobileColumnGroup, TableColumn, TableColumns } from "./table-column-types";
export type { ColumnDivider } from "./table-antd-layout";
export type { SearchFacet, SearchFacetOption, SearchFacetState } from "./search-facet";
export type { SearchSuggest } from "./search-suggest";
export { withControls } from "./cell-controls";
export { headerMinWidthOf, minWidthOf } from "./column-state";
export { VALUE_KIND_WIDTH, fixedWidthOfKind, minWidthOfKind, type ValueKind, type ValueKindWidth } from "../value-kind";
// 结构化行动作的类型(`actionsColumn(…, { items })` 的返回项)。
export type { RowAction, RowActionSelectEvent } from "./row-actions";

/** 表格子入口的分组桶:查询状态、列预设与列装饰器、日期区间列、实体筛选列(由 index.ts 整体再导出)。 */

// 查询状态(解析 / 序列化 / 合并)与 URL / 本地查询钩子;`@easy-enterprise/ui/table/query` 是同一组导出。
export * from "./query";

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
export type { MobileColumnGroup, TableColumn, TableColumns } from "./table-column-types";

export { DEFAULT_DATE_RANGE_PRESETS, FILTER_DATE_RANGE_PRESETS } from "../date-presets";
export {
  DATE_RANGE_DAY_FORMAT,
  DATE_RANGE_LABELS_EN,
  DEFAULT_DATE_RANGE_LABELS,
  dateRangeColumn,
  dateRangeLabelsOf,
  type DateRangeColumnOptions,
  type DateRangeFilter,
  type DateRangeLabels,
} from "./date-range-column";

export { entityColumn, type EntityColumnOptions, type EntityFilter, type EntityPickerBinding } from "./entity-column";
export { ENTITY_COLUMN_LABEL_CATALOG, type EntityColumnLabels } from "./entity-column-labels";

export type { SearchFacet, SearchFacetOption, SearchFacetState } from "./search-facet";
export { clearSearchSuggestMemo, type SearchSuggest } from "./search-suggest";
export { SEARCH_SUGGEST_LABEL_CATALOG, type SearchSuggestLabels } from "./search-suggest-labels";

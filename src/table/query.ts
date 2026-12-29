/**
 * `@easy-enterprise/ui/table/query` —— 表格查询状态:解析 / 序列化 / 合并查询参数的纯函数、类型,
 * 以及把它接到地址栏(`useTableQueryWith`)或组件内存(`useLocalTableQuery`)的钩子。
 *
 * 不加载 antd 与任何表格组件:宿主的 API 层、列表页的查询参数逻辑从这里引入;`@easy-enterprise/ui/table` 同名再导出。
 */

export {
  DEFAULT_PAGE_SIZE,
  PAGE_SIZE_OPTIONS,
  applyTableQueryPatch,
  dateRangeFilters,
  formatSort,
  hasTableFilters,
  isIsoDay,
  mergeTableQueryParams,
  parseSort,
  parseTableQuery,
  sameFilterValues,
  serialiseTableQuery,
  tableListParams,
  tableQueryOf,
  type ListParams,
  type Page,
  type TableQuery,
  type TableQueryConfig,
  type TableQueryDefaults,
  type TableQueryPatch,
  type TableFacet,
  type TableQueryState,
  type TableSort,
  type TableSortOrder,
  type TableTotal,
  type TableTotals,
} from "./table-query";

export { useLocalTableQuery, useTableQueryWith, type TableHistory } from "./use-table-query";

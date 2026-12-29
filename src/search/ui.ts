/**
 * `@easy-enterprise/ui/search-ui` — 检索工作台组件:分面筛选 `FacetPanel`、检索记录 `SearchHistoryPopover`、
 * 检索式输入框 `QueryInput`。客户端组件;分面 / 检索式的纯函数(可见项、勾选切换、着色分段、字段建议)在
 * `@easy-enterprise/ui/search`(无 React)。不进根入口。
 */
export { FacetPanel, FACET_PANEL_LABEL_CATALOG, type FacetHeadingLevel, type FacetPanelLabels, type FacetPanelProps, type FacetPanelSize } from "./facet-panel";
export type { FacetGroup, FacetOption } from "./facet-panel-model";
export {
  SearchHistoryPopover,
  SEARCH_HISTORY_LABEL_CATALOG,
  type SearchHistoryItem,
  type SearchHistoryPopoverLabels,
  type SearchHistoryPopoverProps,
  type SearchHistoryTriggerArgs,
} from "./search-history-popover";
export { collapseHistoryRepeats, formatHistoryTime } from "./search-history-format";
export {
  QueryInput,
  QUERY_INPUT_LABEL_CATALOG,
  type FieldSuggestion,
  type QueryError,
  type QueryField,
  type QueryInputLabels,
  type QueryInputProps,
  type QueryRange,
  type QueryToken,
  type QueryTokenKind,
} from "./query-input";

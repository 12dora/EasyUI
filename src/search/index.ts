/**
 * `@easy-enterprise/ui/search` — 中文检索与检索工作台的纯函数(无 React / antd):中文 / 拼音命中、高亮区间、
 * 分面可见项与勾选切换、检索式着色分段与字段建议。组件(`FacetPanel` / `SearchHistoryPopover` / `QueryInput`)在 `./search-ui`。
 */
export {
  chineseHitOf,
  chineseHitRank,
  matchesChineseQuery,
  rankChineseHits,
  type ChineseHitKind,
  type ChineseQuerySubject,
  type PersonQuerySubject,
} from "./chinese-query";
export {
  highlightRanges,
  splitByRanges,
  type HighlightRange,
  type HighlightRangesOptions,
  type HighlightSubject,
} from "./highlight-ranges";
export {
  FACET_COLLAPSE_AFTER,
  facetOptionSubject,
  facetSelectedCount,
  facetVisibility,
  filterFacetOptions,
  toggleFacetValue,
  type FacetGroup,
  type FacetOption,
  type FacetVisibility,
  type FacetVisibilityArgs,
} from "./facet-panel-model";
export {
  applyFieldSuggestion,
  fieldWordAt,
  matchQueryFields,
  querySegments,
  singleLine,
  type FieldSuggestion,
  type FieldWord,
  type QueryError,
  type QueryField,
  type QueryRange,
  type QuerySegment,
  type QueryToken,
  type QueryTokenKind,
} from "./query-input-model";

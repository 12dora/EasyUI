"use client";

/**
 * Header search / filter / sort decorators.
 *
 * List pages add header capability only through these: the column renders the
 * current query (`filteredValue` / `sortOrder`) and nothing else, while writes
 * go through `DataTable`'s `onChange` into the query hook. That is what keeps
 * back/forward and the header UI from drifting apart.
 *
 * The glyphs are inline SVG on purpose — `@ant-design/icons` would become a
 * second optional peer for two 12px shapes.
 */

import type { ReactNode } from "react";
import type { ColumnType } from "antd/es/table";
import type { ColumnFilterItem, FilterDropdownProps, SortOrder } from "antd/es/table/interface";

import type { EntityPickerItem } from "../antd/entity-picker";
import type { NumericInput } from "../format";
import type { DateRangeFilter, DateRangeLabels } from "./date-range-column";
import type { EntityFilter } from "./entity-column-filter";
import { withCellTransform } from "./cell-decorators";
import { SORT_DIRECTIONS_FLIP } from "./data-table-sort";
import { memoHeader, shallowDeps, signatureOf, stableStringValues } from "./header-memo";
import { highlightTransform } from "./highlight-cell";
import { HeaderLabelledIcon, KeywordFilterDropdown } from "./keyword-filter-dropdown";
import { withFittedHeaderWidth } from "./node-text";
import { matchesChineseQuery, type PersonQuerySubject } from "../search/chinese-query";
import { searchFacetStateOf, type SearchFacet, type SearchFacetState } from "./search-facet";
import type { SearchSuggest, SearchSuggestMark } from "./search-suggest";
import { searchSuggestMarkOf } from "./search-suggest-mark";
import { sameFilterValues, type Page, type TableQueryState } from "./table-query";
import type { ColumnMerge } from "./table-merge";
import type { ColumnDivider } from "./table-antd-layout";
import type { ColumnFit } from "./width-budget";
import type { UiLocale } from "../label-locale";

export interface HeaderFilterOption {
  text: string;
  value: string;
  /** Hierarchical options (pair with `filterMode: "tree"`). */
  children?: readonly HeaderFilterOption[];
}

/**
 * 这一列在手机卡片模式(`TableCards`)里的角色。表格模式完全读不到它。
 *
 * - `"hidden"` —— 卡片里不展示(桌面上有用、手机上纯噪声的列:ID、创建人、宽度占位列);
 * - `"title"` —— 抢下卡片的标题行(默认是第一列数据列,但排序后第一列未必是那个"名字")。
 */
export type MobileColumnRole = "hidden" | "title";

/**
 * 列的数据形态,由 `column-presets` 的预设写上。表格模式不读它;手机卡片靠它判断
 * 哪一列是操作列(而不是"凡是 fixed:right 都当操作列")、哪些值要右对齐、空值怎么处理。
 */
export type ColumnKind = "date" | "datetime" | "money" | "quantity" | "number" | "percent" | "status" | "person" | "actions" | "text";

/**
 * 带移动端标记的列定义。
 *
 * 只是给 antd 的 `ColumnType` 加一个可选字段:桌面表格原样透传(antd 忽略不认识的 key),
 * 手机卡片读它决定标题与取舍。列装饰器(`searchColumn` / `filterColumn` / `sortColumn`)
 * 都用展开语法复制列对象,所以标记可以加在装饰前后的任何一层。
 */
export interface MobileColumn<T> extends ColumnType<T> {
  mobile?: MobileColumnRole;
  /**
   * 纵向分割线(0.87):在这一列的起始侧(`"start"`)或结束侧(`"end"`)画一条加粗竖线,表头、表体、自动合计行同一条,
   * 如列组之间、汇总列之前。列组上写 = 组表头格 + 组里第一个 / 最后一个叶子。与宿主 `className` / `onCell` 合并;
   * 不改内边距(表格边距照旧)。不要在 `onCell` / `onHeaderCell` 里手写 border。手机卡片不适用。
   */
  divider?: ColumnDivider;
  /** 数据形态,见 `ColumnKind`;预设自动写上,手写列也可以标。 */
  kind?: ColumnKind;
  /**
   * 空值在手机卡片里的处理:`"hide"`(缺省)整行不展示,`"show"` 展示占位。
   * 预设的 `empty` 选项落在这里;预设自己对空值渲染 `null`("hide")或占位("show")。
   */
  emptyValue?: "hide" | "show";
  /**
   * 表头检索框的 placeholder,由 `searchColumn` / `clientSearchColumn` 原样落在列上。
   *
   * 手机卡片的工具条没有表头可依附,输入框需要自己说明检索的是哪一列;漏斗里的 placeholder
   * 关在 `filterDropdown` 的闭包里读不到,所以在这里留一份。手动填也可以。
   */
  searchPlaceholder?: string;
  /**
   * 日期区间列的标记,由 `dateRangeColumn` 写上。
   *
   * 这种列也有 `filterDropdown`,但它不是关键词检索:手机卡片靠这个标记把它从检索框里剔出去,
   * 换成两个原生日期输入(区间的两个 key、当前值与文案都在这里)。
   */
  dateRange?: DateRangeFilter;
  /**
   * 实体筛选列的标记,由 `entityColumn` 写上:手机卡片靠它把这一列从检索框里剔出去,
   * 换成同一个远程选择器(渲染函数与文案来源都在这里)。
   */
  entityFilter?: EntityFilter;
  /** `searchColumn({ facet })` 的分面状态:手机工具条在检索框下面放同一排分段切换。 */
  searchFacet?: SearchFacetState;
  /** `searchColumn({ suggest })` 的建议框:手机工具条的检索框换成同一个建议框(芯片、建议列表)。 */
  searchSuggest?: SearchSuggestMark;
  /**
   * `controlledSearchColumn` 的 `onSearch`:手机卡片工具条的检索框提交时直接交给它(去掉首尾空白,清空即空串),
   * 不经表格的筛选回调,与表头漏斗同一条通路。
   */
  searchSubmit?: (value: string) => void;
  /**
   * 手机卡片专用的单元格渲染,参数与 `render` 相同;给了就在卡片里替代 `render`,表格不读它。
   *
   * 用于表格与卡片排法不同的单元格:表格里排在数字左边的图标按钮(走势、历史),在卡片里
   * 应排到值后面,否则左对齐的值被图标顶开。方法写法让宿主可以把 `value` 标成具体类型。
   */
  cardRender?(value: unknown, record: T, index: number): ReactNode;
  /** 表头右沿出现列宽拖柄(指针拖动 / 聚焦后 ←→),拖过的宽度进列状态(`columnState`)。 */
  resizable?: boolean;
  /** 列设置里不能隐藏(钉住的列、动作列同样不能)。 */
  required?: boolean;
  /**
   * 按内容定宽(同 `EditableTable` 的列 `fit`):列宽 = 当前渲染出的行(本页)里最宽的单元格文字 + 单元格内边距,
   * 夹在 [max(`min`, 表头所需), `max` ?? `FIT_MAX_WIDTH`(320px)] 之间;显式数字 `width` 优先,不量。
   * 行变了(刷新、翻页、排序、展开子行)、行高档位 / 单元格边距变了、表格从隐藏变为显示、字体加载完时重量。
   * 虚拟滚动时只量视口里渲染出的行。用户隐藏的列不计;用户拖过列宽后按用户列宽,不再按内容定宽。长文本列配 `withEllipsis(col, { fit: { max } })`(超出上限省略、悬停看全文;
   * 容器放不下时这种列先往下限收窄,再不够才横向滚动)。手机卡片不适用。
   * 任一列写了 `fit` / `grow`,表格改按权重定宽(定宽布局,不被 rc-table 的 `min-width: 100%` 按比例拉宽),见 `grow`。
   */
  fit?: ColumnFit;
  /**
   * 余量的分配权重(同 `EditableTable` 的列 `grow`,但列表表格缺省一律 0):表格里任一列写了 `fit` / `grow` 时,
   * 容器比各列宽之和宽出的部分按 `grow` 比例分给写了 `grow > 0` 的列(如操作列 `actionsColumn(col, { grow: 1 })` 或备注列)。
   * 没有任何列 `grow > 0` 时余量留在表格右侧(空白),各列保持自己的宽。没写 `grow` 的数字 `width` 列不伸展;
   * 数字 `width` 的列写了 `grow > 0` 照样分余量(数字宽是它的基础宽,如 `actionsColumn` 的档位宽、金额预设列)。
   */
  grow?: number;
  /**
   * 表头标题的纯文字,只用来按表头定列宽。标题是函数组件(运行时才知道文字,如按表单值切换的「数量 / 含税数量」)
   * 时给最长的那一版;缺省从 `title` 的宿主元素里取可见文字(函数组件不往里猜)。
   */
  headerText?: string;
  /**
   * 合计行里这一列的态度:`"sum"` = `ClientTable` 对已加载的行求和(显式开启,金额预设**不**默认求和:
   * 单价列也用同一个预设);`"none"` = 这一列不出合计(`DataTable` 即使 `Page.totals` 带了同名键也不画)。
   * 缺省 = `ClientTable` 不求和、`DataTable` 有服务端合计就画。
   */
  aggregate?: "sum" | "none";
  /** `aggregate: "sum"` 时按行取要相加的值;`moneyColumn` / `quantityColumn` / `numericColumn` 写成自己的 `pick`,手写列缺省读 `dataIndex`。 */
  aggregateValue?: (row: T) => NumericInput;
  /**
   * 多币种列按行取币种:合计按币种分开求和、分开显示(`¥1,234.00 · US$56.00`),从不跨币种相加。
   * `moneyColumn` 的 `currency` 给了函数就自动写上;不给 = 整列一个合计。
   */
  aggregateCurrency?: (row: T) => string | undefined;
  /**
   * 合计的格式化(十进制字符串 + 币种 → 节点),与这一列单元格同一口径;金额 / 数量 / 数值预设写上,
   * 手写列不给就按千分位数字显示。
   */
  formatTotal?: (total: string, currency?: string) => ReactNode;
  /**
   * 相邻行合并键相同时合成一格(跨行):`true` = 按 `dataIndex` 的值(没有 `dataIndex` 时比的是整条记录,永不合并),
   * 函数 = 按行取键(`Object.is` 比较);空键(`null` / `undefined` / `""`)从不合并,函数返回 `undefined` 即让该行单独成格。
   * 按屏幕顺序算(筛选、排序之后,只在当前页内);`DataTable` / `ClientTable` / `DensityTable` 支持,`DataTableShell` 不支持。
   * 虚拟滚动、可展开 / 树形、手机卡片、行拖拽生效时、非受控表头筛选 / 多列排序下不合并;有合并列的表格不自动虚拟、不做行动画。
   * 悬停合并格时高亮它跨的所有行(antd 行为),点击只激活首行。见 `table-merge`。
   */
  merge?: ColumnMerge<T>;
  /** 只在另一列合并列(列 `key`,没有时为 `dataIndex`)的合并范围内合并,如「合同」只在同一「客户」内合并。 */
  mergeWithin?: string;
}

// 下面的装饰器都收 / 回 `MobileColumn`:标记才能写在最里层的列字面量上而不被 TS 拒收,
// 也才能穿过一串装饰(它们全是展开复制)活到卡片那一端。`MobileColumn` 是 `ColumnType`
// 的超集,所以对表格侧完全透明。

export { TABLE_SCROLL } from "./table-scroll-default";

/** Copy for the header dropdowns — a subset of `DataTableLabels`. */
export interface TableHeaderLabels {
  search: string;
  reset: string;
  filter: string;
  /**
   * `dateRangeColumn` 的文案(确定 / 重置 / 开始日期 / 结束日期);只覆盖给出的那几句,
   * 其余按 `dateRangeColumn` 的 `locale` 取缺省值(默认中文)。
   */
  dateRange?: Partial<DateRangeLabels>;
}

export { withEllipsis, type WithEllipsisFit, type WithEllipsisOptions } from "./table-ellipsis";

/** In-memory sort for a small table whose rows are all loaded. */
export function withClientSort<T>(column: MobileColumn<T>, compare: (a: T, b: T) => number): MobileColumn<T> {
  return withFittedHeaderWidth({ ...column, sorter: compare });
}

interface SearchColumnShared {
  query: TableQueryState;
  /** 缺省取 `TABLE_LABEL_CATALOG`(搜索 / 重置),逐键覆盖。 */
  labels?: Partial<TableHeaderLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  placeholder?: string;
  /**
   * Dropdown test id, default `<param>-search`; input `-input`, buttons `-submit` / `-reset`, icon `-icon`, facet `-facet`;
   * with `suggest`: list `-suggestions` (option `-suggestions-<id>`, its checkbox `-check`, count `-count`), status `-suggestions-status`, chip `-chip-<id>`.
   */
  testId?: string;
}

/** 关键词检索列(缺省形态):`param` 必给,可再带分面 / 建议。 */
interface KeywordSearchOptions<S extends EntityPickerItem> {
  /** Query parameter name (usually `q`); also the column's key in antd's `onChange`. */
  param: string;
  /**
   * 同一个漏斗里的分面(全部 / 集团 / 独立):写自己的查询参数,与关键词一起「搜索」、一起「重置」;
   * 关键词或非基线的分面任一生效即图标高亮。见 `search-facet.tsx`。
   */
  facet?: SearchFacet;
  /**
   * 边打边出远程建议(客户、产品……),打开即列出顶层候选:选中一条即按它的 id 写 `suggest.param`(同时清掉关键词),漏斗不关;
   * `multiple` 勾选多个、`parentOf` 层级、`getCount` 计数。回车而没有高亮建议时仍按关键词检索;
   * 「重置」两者一起清;任一生效即图标高亮。见 `search-suggest.ts`。
   */
  suggest?: SearchSuggest<S>;
}

/**
 * 只选实体的检索列:列表的关键词 `q` 在别的列、或根本不搜这个字段时,省略 `param` 只给 `suggest`。
 * 输入只收窄候选,回车没有高亮项什么也不做(漏斗不关),没有「搜索」按钮,「重置」只清 `suggest.param`,
 * 图标在 `suggest.param` 有值时高亮;列 key 取 `suggest.param`。手机卡片的检索框同样只做建议。不带分面。
 */
interface SuggestOnlySearchOptions<S extends EntityPickerItem> {
  param?: undefined;
  facet?: undefined;
  suggest: SearchSuggest<S>;
}

export type SearchColumnOptions<S extends EntityPickerItem = EntityPickerItem> = SearchColumnShared & (KeywordSearchOptions<S> | SuggestOnlySearchOptions<S>);

/** 列 key 与关键词参数:带 `param` 时同名;只带建议时列 key 取建议参数、没有关键词。 */
function searchKeyOf<S extends EntityPickerItem>(options: SearchColumnOptions<S>): { key: string; param: string | undefined } {
  return options.param === undefined ? { key: options.suggest.param, param: undefined } : { key: options.param, param: options.param };
}

/** antd 受控的 `filteredValue`:关键词列是关键词;只带建议的列是选中的 id(别的列的筛选变更也会带上它,不能报空把选择清掉)。 */
function searchFilteredValue(param: string | undefined, key: string, query: TableQueryState): string[] | null {
  const values = param === undefined ? (query.filters[key] ?? []) : (query.filters[param] ?? []).slice(0, 1);
  return values.length > 0 ? [...values] : null;
}

/** 分面 / 建议的状态,与落在列上的标记:二者都不在 antd 的筛选通道里,`filtered` 显式给出,表头的高亮态才算上它。 */
function searchFacets<T, S extends EntityPickerItem>(options: SearchColumnOptions<S>, param: string | undefined, keyword: string) {
  const facet = options.facet ? searchFacetStateOf(options.facet) : undefined;
  const suggest = options.suggest ? searchSuggestMarkOf(options.suggest, param, options.locale) : undefined;
  const active = Boolean(facet?.active) || Boolean(suggest?.active);
  const filtered = facet || suggest ? { filtered: Boolean(keyword) || active } : {};
  const columnProps: Partial<MobileColumn<T>> = { ...filtered, ...facetMarks(facet, suggest) };
  return { facet, suggest, columnProps, active };
}

/** 落在列上给手机卡片读的标记:分面状态、建议框。 */
function facetMarks(facet: SearchFacetState | undefined, suggest: SearchSuggestMark | undefined) {
  return { ...(facet ? { searchFacet: facet } : {}), ...(suggest ? { searchSuggest: suggest } : {}) };
}

/**
 * 分面 / 建议读到的查询切片:控制器(`TableQuery`)身份不变、查询状态变了时,也要算作新签名
 * (否则选中的 id、图标高亮停在旧值上)。
 */
function searchSlices<S extends EntityPickerItem>({ facet, suggest }: SearchColumnOptions<S>): unknown[] {
  const facetSlice = facet ? [facet.table.query.filters[facet.param] ?? null, facet.table.query.defaultFilters?.[facet.param] ?? null] : null;
  const suggestSlice = suggest ? (suggest.table.query.filters[suggest.param] ?? null) : null;
  return [facetSlice, suggestSlice];
}

/** 缓存槽位与依赖:受控列(给了 `onSearch`)单独一个槽位,回调按引用进依赖。 */
function searchMemoKey<S extends EntityPickerItem>(options: SearchColumnOptions<S>, id: string, onSearch: ((value: string) => void) | undefined) {
  const deps = [...shallowDeps(options.facet), ...shallowDeps(options.suggest)];
  if (!onSearch) return { slot: `search:${id}`, deps };
  return { slot: `controlled-search:${id}`, deps: [...deps, onSearch] };
}

/**
 * 受控列的写入口:补丁里只有这一列的关键词(提交是 `[关键词]` 或 `[]`,重置是 `[]`)。
 * 与已应用值相同就不调用 `onSearch`(漏斗照样收起):同 antd 筛选通道与卡片检索框,没改的「搜索」不让宿主回第一页重新取数。
 */
function controlledWrite(param: string | undefined, onSearch: ((value: string) => void) | undefined, applied: string) {
  if (!onSearch || param === undefined) return undefined;
  return (patch: Record<string, string[]>) => {
    const next = patch[param]?.[0] ?? "";
    if (next !== applied) onSearch(next);
  };
}

/**
 * 检索列的表头部件(列 key、受控值、漏斗、图标、给卡片的标记):参数与查询切片不变时整份复用,见 `header-memo`。
 * `onSearch`(只有 `controlledSearchColumn` 给):漏斗的提交 / 重置不走 antd 筛选通道,直接交给它;它进缓存依赖(按引用比)。
 */
function searchHeaderParts<T, S extends EntityPickerItem>(options: SearchColumnOptions<S>, onSearch?: (value: string) => void): Partial<MobileColumn<T>> {
  const { query, labels, placeholder, locale } = options;
  const { key, param } = searchKeyOf(options);
  const testId = options.testId ?? `${key}-search`;
  const value = param === undefined ? "" : (query.filters[param]?.[0] ?? "");
  const filteredValue = searchFilteredValue(param, key, query);
  const signature = signatureOf(key, param, testId, value, filteredValue, placeholder, locale, labels?.search, labels?.reset, searchSlices(options));
  const { slot, deps } = searchMemoKey(options, `${key}:${testId}`, onSearch);
  return memoHeader(slot, signature, deps, () => {
    const { facet, suggest, columnProps, active: facetActive } = searchFacets<T, S>(options, param, value);
    const active = Boolean(value) || facetActive;
    const write = controlledWrite(param, onSearch, value);
    return {
      key,
      // 手机卡片的检索框读它(漏斗里的 placeholder 在闭包里,列上读不到)。
      ...(placeholder ? { searchPlaceholder: placeholder } : {}),
      ...columnProps,
      ...(onSearch ? { searchSubmit: onSearch } : {}),
      filteredValue,
      filterDropdown: (props: FilterDropdownProps) => (
        <KeywordFilterDropdown
          {...props}
          labels={{ search: labels?.search, reset: labels?.reset, placeholder }}
          locale={locale}
          testId={testId}
          target={{ param, facet, suggest, write }}
        />
      ),
      filterIcon: (filtered: boolean) => (
        <HeaderLabelledIcon testId={testId} active={filtered || active} glyph="search" label={labels?.search} locale={locale} />
      ),
    };
  });
}

/**
 * Header keyword search: one input plus search / reset inside the funnel, Enter submits.
 *
 * The column's `key` is forced to `param` so antd reports the filter under that
 * name; `dataIndex` is left to sorting (`sortColumn` uses it as the server sort key).
 *
 * Build columns inside `useMemo` (deps: the `TableQuery` / options they read). A host that
 * rebuilds them every render still works: header parts are reused while the params and the
 * column's query slice are unchanged, so an open funnel keeps its unsubmitted input.
 */
export function searchColumn<T, S extends EntityPickerItem = EntityPickerItem>(column: MobileColumn<T>, options: SearchColumnOptions<S>): MobileColumn<T> {
  return buildSearchColumn<T, S>(column, options, undefined);
}

function buildSearchColumn<T, S extends EntityPickerItem>(column: MobileColumn<T>, options: SearchColumnOptions<S>, onSearch: ((value: string) => void) | undefined): MobileColumn<T> {
  const { param } = searchKeyOf(options);
  const value = param === undefined ? "" : (options.query.filters[param]?.[0] ?? "");
  // 关键字生效时文字单元格标出命中(无关键字时撤掉高亮,render 不变)。
  const highlighted = withCellTransform<T, MobileColumn<T>>(column, "highlight", highlightTransform<T>(value));
  return withFittedHeaderWidth({ ...highlighted, ...searchHeaderParts<T, S>(options, onSearch) });
}

export interface FilterColumnOptions {
  param: string;
  query: TableQueryState;
  options: readonly HeaderFilterOption[];
  /**
   * Multi-select by default (the backend splits on commas / `IN`). Pass `false` only for mutually
   * exclusive scopes (a tree whose parent already includes its children, a "reviewed / not" switch).
   */
  multiple?: boolean;
  /** 缺省取 `TABLE_LABEL_CATALOG`(漏斗的读屏名「筛选」),逐键覆盖。 */
  labels?: Partial<TableHeaderLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /**
   * This column's default selection; falls back to the one carried by the query
   * state (`defaults.filters`). A selection equal to the default does not count
   * as filtering, so the funnel stays dim.
   */
  defaults?: readonly string[];
  /** Accessible name for the funnel; defaults to the generic "filter" label. */
  filterLabel?: string;
  /** antd's native filter presentation; pass `"tree"` for hierarchical `options`. */
  filterMode?: "menu" | "tree";
  /** Give the funnel a search box (required once the option list is long). */
  filterSearch?: boolean;
  testId?: string;
}

/**
 * Header enum filter (antd `filters` + controlled `filteredValue`).
 *
 * A declared default (a bank list showing only active banks) is still ticked and
 * still sent to the backend, but it is not a condition the user added: the
 * funnel lights up only when the selection differs from the default, otherwise
 * a pristine page is covered in highlights and "am I filtering?" is unreadable.
 *
 * Build columns inside `useMemo`; when a host rebuilds them every render, the `filters`
 * array, `filteredValue` and icon are reused while params and the selection are unchanged,
 * so ticks made in an open funnel are not reset.
 */
export function filterColumn<T>(column: MobileColumn<T>, config: FilterColumnOptions): MobileColumn<T> {
  return withFittedHeaderWidth({ ...column, ...filterHeaderParts<T>(config) });
}

function filterHeaderParts<T>(config: FilterColumnOptions): Partial<MobileColumn<T>> {
  const { param, query, labels } = config;
  const values = query.filters[param] ?? [];
  const active = isFiltering(values, config);
  const testId = config.testId ?? `${param}-filter`;
  const label = config.filterLabel ?? labels?.filter;
  const { options, multiple, filterMode, filterSearch, locale } = config;
  const signature = signatureOf(testId, values, active, label, locale, options, multiple, filterMode, filterSearch);
  return memoHeader(`filter:${param}:${testId}`, signature, [], () => ({
    key: param,
    ...nativeFilterProps<T>(config),
    filteredValue: appliedFilterValues(`filter:${param}:${testId}`, values),
    filterIcon: () => <HeaderLabelledIcon testId={testId} active={active} glyph="filter" label={label} locale={locale} />,
  }));
}

/**
 * 已应用的选择单独缓存(只认取值):宿主在漏斗打开时刷新选项(文案、可选项),表头部件随之重建,
 * 但 `filteredValue` 仍是同一个数组,antd 不会把没提交的勾选重置成已应用的值。
 */
function appliedFilterValues(slot: string, values: readonly string[]): string[] | null {
  if (values.length === 0) return null;
  return memoHeader(`${slot}:applied`, signatureOf(values), [], () => stableStringValues(values));
}

/** antd's native filter props: options (possibly nested), presentation, search box, single/multi. */
function nativeFilterProps<T>(
  config: FilterColumnOptions,
): Pick<ColumnType<T>, "filters" | "filterMode" | "filterSearch" | "filterMultiple"> {
  const { options, multiple, filterMode, filterSearch } = config;
  return {
    filters: filterItems(options),
    ...(filterMode ? { filterMode } : {}),
    ...(filterSearch ? { filterSearch } : {}),
    filterMultiple: multiple ?? true,
  };
}

/** Should the funnel light up? Only with a selection that differs from this column's default. */
function isFiltering(values: readonly string[], config: FilterColumnOptions): boolean {
  const defaults = config.defaults ?? config.query.defaultFilters?.[config.param] ?? [];
  return values.length > 0 && !sameFilterValues(values, defaults);
}

/** Options → antd `filters`; nested options keep their `children` (only `filterMode: "tree"` reads them). */
function filterItems(options: readonly HeaderFilterOption[]): ColumnFilterItem[] {
  return options.map((option) => ({
    text: option.text,
    value: option.value,
    ...(option.children ? { children: filterItems(option.children) } : {}),
  }));
}

/**
 * 服务端分面 → 表头筛选项(`filterColumn` 的 `options`)。
 *
 * `labels` 把取值翻成宿主自己的文案(值 → 文案,缺的取值退回后端给的 `text`);
 * 页面没带这个维度(还没加载、或后端不出分面)返回 `undefined`,宿主 `?? 自己的固定选项` 兜底。
 */
export function facetOptions(
  facets: Page<unknown>["facets"],
  key: string,
  labels?: Readonly<Record<string, string>>,
): HeaderFilterOption[] | undefined {
  const list = facets?.[key];
  if (!list || list.length === 0) return undefined;
  return list.map((facet) => ({ value: facet.value, text: labels?.[facet.value] ?? facet.text }));
}

/** Controlled `sortOrder` for one server sort key under the current query. */
export function sortOrderFor(query: TableQueryState, key: string): SortOrder {
  if (query.sort?.key !== key) return null;
  return query.sort.order === "asc" ? "ascend" : "descend";
}

/**
 * Add server-side sorting. `key` must be on the endpoint's backend whitelist.
 *
 * `dataIndex` defaults to `key`: antd reports the sorted column through `field`
 * (i.e. `dataIndex`), and the same column may already have given its `key` to
 * `searchColumn` — so the sort key and `dataIndex` have to agree.
 */
export function sortColumn<T>(column: MobileColumn<T>, key: string, query: TableQueryState): MobileColumn<T> {
  return withFittedHeaderWidth({
    ...column,
    dataIndex: column.dataIndex ?? key,
    sorter: true,
    sortOrder: sortOrderFor(query, key),
    // 与表格级同一口径:第三次点击翻向,antd 的提示不再出现「取消排序」。
    sortDirections: SORT_DIRECTIONS_FLIP,
  });
}

/**
 * Minimal query state for an in-memory table: no paging, no server sort.
 *
 * Unpaginated tables (API keys, import results) have no `useTableQueryWith` —
 * the caller holds the keyword and filters the rows itself — but the header is
 * still the only place search lives, so the same funnel binds to a bare string.
 */
export function clientQueryState(param: string, value: string): TableQueryState {
  const trimmed = value.trim();
  return { filters: trimmed ? { [param]: [trimmed] } : {}, q: "", sort: null, page: 1, pageSize: 0 };
}

export interface ClientSearchOptions<T = unknown> {
  /** Query key (also the key antd reports this column under). */
  param: string;
  /** Current keyword (the caller's state). */
  value: string;
  /** 缺省取 `TABLE_LABEL_CATALOG`(搜索 / 重置),逐键覆盖。 */
  labels?: Partial<TableHeaderLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  placeholder?: string;
  testId?: string;
  /**
   * People column: the row's name + directory pinyin, and antd filters the rows
   * itself through `matchesChineseQuery` (contract: directory pinyin) — so「wxm」
   * 「wangxiaoming」「小明」all find 王小明 without the host writing a matcher.
   *
   * Omit it and the column behaves exactly as before: no `onFilter`, so
   * filtering the rows stays the caller's job.
   */
  subject?: (record: T) => PersonQuerySubject;
}

/** Header keyword search for an in-memory table — same funnel, value owned by the caller. */
export function clientSearchColumn<T>(column: MobileColumn<T>, options: ClientSearchOptions<T>): MobileColumn<T> {
  const { param, value, subject, ...rest } = options;
  const searchable = searchColumn<T>(column, { ...rest, param, query: clientQueryState(param, value) });
  if (!subject) return searchable;
  return {
    // 人员列:拼音 / 首字母命中也标到名字上(同一格换成带拼音的高亮)。
    ...withCellTransform<T, MobileColumn<T>>(searchable, "highlight", highlightTransform(value, subject)),
    onFilter: (filterValue, record: T) => matchesChineseQuery(String(filterValue), subject(record)),
  };
}

export interface ControlledSearchOptions {
  /** 列 key(antd `onChange` 里这一列的筛选也报在这个名下);通常就是接口的关键词参数名。 */
  param: string;
  /** 当前已应用的关键词(宿主状态);决定表头高亮、漏斗初始草稿与单元格命中高亮。 */
  value: string;
  /**
   * 「搜索」/ 回车(去掉首尾空白后的关键词)与「重置」(空串)都交到这里,漏斗随即收起(手机卡片检索框提交同样交到这里);
   * 与当前 `value` 相同的提交不调用;输入法组字中的回车不提交。改别的筛选时这一列的值不会进 `TableQuery` / `onFilters`。宿主据此改状态、
   * 回到第一页、向服务端重新取数。不经 antd 的筛选通道,`onChange` 不会再报一次这一列。
   * 宿主多半在渲染里重建列:回调最好用 `useCallback` 稳住(不稳也能用,只是每次渲染重建表头部件)。
   */
  onSearch: (value: string) => void;
  /** 缺省取 `TABLE_LABEL_CATALOG`(搜索 / 重置),逐键覆盖。 */
  labels?: Partial<TableHeaderLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  placeholder?: string;
  /** 同 `searchColumn`:缺省 `<param>-search`,输入框 `-input`、按钮 `-submit` / `-reset`、图标 `-icon`。 */
  testId?: string;
}

/**
 * 受控的表头关键词检索:同一个漏斗(输入框 + 搜索 / 重置、回车提交、放大镜高亮、命中高亮),
 * 值由宿主持有、提交经 `onSearch` 交回宿主,不要 `TableQuery`。
 *
 * 用在没有查询信封、却要服务端检索的表上 —— 如滑窗里经 antd 受控 `pagination` 服务端分页的 `DensityTable`;
 * 有 `TableQuery` 的列表页照旧用 `searchColumn`,全量在内存的表用 `clientSearchColumn`。
 * 手机卡片(`ClientTable` / `DataTable` 的卡片形态)的检索框同样提交到 `onSearch`(列上的 `searchSubmit` 标记)。
 */
export function controlledSearchColumn<T>(column: MobileColumn<T>, options: ControlledSearchOptions): MobileColumn<T> {
  const { param, value, onSearch, ...rest } = options;
  return buildSearchColumn<T, EntityPickerItem>(column, { ...rest, param, query: clientQueryState(param, value) }, onSearch);
}

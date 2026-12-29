/**
 * 表格族的双语默认文案(纯数据, 服务端也可 import)。
 *
 * 文案对象原先散在 `date-range-column.tsx` / `table-cards-toolbar.tsx` 里, 那两个文件照旧按原名
 * 再导出; 集中到这里是为了让组件按 `locale` 取默认值时不和组件文件互相 import。
 * 宿主仍可经 `labels` / `labels.dateRange` / `labels.cards` 逐键覆盖。
 */
import { defaultLabelsOf, mergeLabels, uiLocaleOf, type BilingualLabels, type UiLocale } from "../label-locale";
import type { DataTableLabels } from "./data-table";
import type { DateRangeLabels } from "./date-range-column";
import type { TableCardsLabels } from "./table-cards-toolbar";
import { TABLE_SORT_LABELS_EN, TABLE_SORT_LABELS_ZH, type TableSortLabels } from "./table-sortable-model";

/** 补齐后的表格文案:拖拽排序键在 `DataTableLabels` 里可选(宿主可不给),补齐后必有。 */
export type ResolvedTableLabels = DataTableLabels & TableSortLabels & TableTotalLabels;

/** 合计行 / 合计卡的文案(服务端合计或 `aggregate: "sum"` 的列才会用到)。 */
export interface TableTotalLabels {
  /** 合计行第一格与手机合计卡的标题(一页放得下时只有这一行)。 */
  total: string;
  /** 分页时上面一行:当前页的行之和。 */
  pageTotal: string;
  /** 分页时下面一行:全部筛选结果之和。 */
  allTotal: string;
}

/** 日期区间筛选的中文默认文案(中文宿主直接用)。 */
export const DEFAULT_DATE_RANGE_LABELS: DateRangeLabels = {
  confirm: "确认",
  reset: "重置",
  start: "开始日期",
  end: "结束日期",
  filter: "按日期筛选",
  quickRanges: "快捷区间",
  presets: {
    today: "今天",
    yesterday: "昨天",
    last7Days: "近 7 天",
    last30Days: "近 30 天",
    thisWeek: "本周",
    lastWeek: "上周",
    thisMonth: "本月",
    lastMonth: "上月",
    thisQuarter: "本季度",
    lastQuarter: "上季度",
    thisYear: "本年",
    lastYear: "上年",
    last12Months: "近 12 个月",
  },
};

/** 日期区间筛选的英文默认文案。 */
export const DATE_RANGE_LABELS_EN: DateRangeLabels = {
  confirm: "OK",
  reset: "Reset",
  start: "Start date",
  end: "End date",
  filter: "Filter by date",
  quickRanges: "Quick ranges",
  presets: {
    today: "Today",
    yesterday: "Yesterday",
    last7Days: "Last 7 days",
    last30Days: "Last 30 days",
    thisWeek: "This week",
    lastWeek: "Last week",
    thisMonth: "This month",
    lastMonth: "Last month",
    thisQuarter: "This quarter",
    lastQuarter: "Last quarter",
    thisYear: "This year",
    lastYear: "Last year",
    last12Months: "Last 12 months",
  },
};

export const DATE_RANGE_LABEL_CATALOG: BilingualLabels<DateRangeLabels> = {
  name: "dateRange",
  "zh-CN": DEFAULT_DATE_RANGE_LABELS,
  en: DATE_RANGE_LABELS_EN,
};

/** 手机卡片列表的中文默认文案(冻结:`tableCardsLabelsOf` 无覆盖时直接返回它,全局共享)。 */
export const DEFAULT_TABLE_CARDS_LABELS: Readonly<TableCardsLabels> = Object.freeze({
  sort: "排序",
  all: "全部",
  selectAll: "全选本页",
  select: "选择",
  filters: "筛选",
});

/** 手机卡片列表的英文默认文案(冻结,同上)。 */
export const TABLE_CARDS_LABELS_EN: Readonly<TableCardsLabels> = Object.freeze({
  sort: "Sort",
  all: "All",
  selectAll: "Select all on page",
  select: "Select",
  filters: "Filters",
});

export const TABLE_CARDS_LABEL_CATALOG: BilingualLabels<TableCardsLabels> = {
  name: "tableCards",
  "zh-CN": DEFAULT_TABLE_CARDS_LABELS,
  en: TABLE_CARDS_LABELS_EN,
};

/**
 * 整张表的完整文案。`DataTable` / `ClientTable` / `TableCards` 的 `labels` 可缺省、可只给部分键,
 * 由 `tableLabelsOf` 按语言补齐。
 */
export const TABLE_LABEL_CATALOG: BilingualLabels<ResolvedTableLabels> = {
  name: "table",
  "zh-CN": {
    search: "搜索",
    reset: "重置",
    filter: "筛选",
    sortAsc: "升序",
    sortDesc: "降序",
    empty: "暂无数据",
    pageSize: "条/页",
    expandRow: "展开",
    collapseRow: "收起",
    total: "合计",
    pageTotal: "本页合计",
    allTotal: "全部合计",
    ...TABLE_SORT_LABELS_ZH,
    dateRange: DEFAULT_DATE_RANGE_LABELS,
    cards: DEFAULT_TABLE_CARDS_LABELS,
  },
  en: {
    search: "Search",
    reset: "Reset",
    filter: "Filter",
    sortAsc: "Sort ascending",
    sortDesc: "Sort descending",
    empty: "No data",
    pageSize: "/ page",
    expandRow: "Expand row",
    collapseRow: "Collapse row",
    total: "Total",
    pageTotal: "Page total",
    allTotal: "Grand total",
    ...TABLE_SORT_LABELS_EN,
    dateRange: DATE_RANGE_LABELS_EN,
    cards: TABLE_CARDS_LABELS_EN,
  },
};

/**
 * 不带 `cards` / `dateRange` 的缺省表格文案,每种语言一份:没有覆盖时每次渲染拿到同一个对象(下游 memo 不失效)。
 * 全局共享,所以冻结;要改请传 `labels` 覆盖,或先复制一份。
 */
const TABLE_BASE_LABELS: Record<UiLocale, Readonly<ResolvedTableLabels>> = {
  "zh-CN": Object.freeze({ ...TABLE_LABEL_CATALOG["zh-CN"], cards: undefined, dateRange: undefined }),
  en: Object.freeze({ ...TABLE_LABEL_CATALOG.en, cards: undefined, dateRange: undefined }),
};

/**
 * 表格文案 = 当前语言的缺省 ← 宿主 `labels`(只覆盖给出的键)。`locale` 缺省 `zh-CN`。
 * `cards` / `dateRange` 不在这里补:卡片文案由 `tableCardsLabelsOf` 按表格语言补,
 * 日期区间文案由列工厂按它自己的 `locale` 补(两者可以不同语言)。
 * 只读:无覆盖时返回的是全局共享的冻结对象;要改请传 `labels`,或先复制一份。
 */
export function tableLabelsOf(labels?: Partial<DataTableLabels> | null, locale?: string | null): Readonly<ResolvedTableLabels> {
  return mergeLabels<ResolvedTableLabels>(TABLE_BASE_LABELS[uiLocaleOf(locale)], labels);
}

/**
 * 卡片文案 = 当前语言的缺省 ← 宿主 `labels.cards`(只覆盖给出的键)。`locale` 缺省 `zh-CN`。
 * 只读:不给 `cards` 时直接返回目录里那一份冻结对象;要改请传 `cards`,或先复制一份。
 */
export function tableCardsLabelsOf(cards?: Partial<TableCardsLabels>, locale?: string): Readonly<TableCardsLabels> {
  const defaults = defaultLabelsOf(TABLE_CARDS_LABEL_CATALOG, locale);
  return cards ? { ...defaults, ...cards } : defaults;
}

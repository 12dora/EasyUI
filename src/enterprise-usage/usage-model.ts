/**
 * 运营数据的纯函数:统计周期 ↔ 查询区间(报表时区)、KPI 涨跌、图表数据映射。不含 React。
 */
import type { HeatmapCell } from "../charts/heatmap-model";
import type { ChartPoint } from "../charts/types";
import { addDays, zonedDay } from "../clock-core";
import { formatPeriodToken, parsePeriodToken, type PeriodGranularity, type PeriodValue } from "../primitives/period-picker-model";
import { urlParam, type UrlParam } from "../url/url-state";
import type { UsageDay, UsageHeatCell, UsageKpi, UsageRange, UsageRangeQuery } from "./types";

/** 服务端分日 / 分小时所用的固定报表时区;「今天」也按它算,与宿主时钟的时区无关。 */
export const REPORT_TZ = "Asia/Shanghai";

export const USAGE_RANGE_OPTIONS = ["7", "30", "90"] as const;
export type UsageRangeDays = (typeof USAGE_RANGE_OPTIONS)[number];

/** 自定义统计周期可选的粒度(月 / 周 / 日期区间);地址栏里别的粒度(年 / 季)按没有处理。 */
export const USAGE_PERIOD_GRANULARITIES: readonly PeriodGranularity[] = ["month", "week", "range"];

/** 后端一次最多查 366 天(与后端平台框架 EasyFrame 的统计窗口上限一致)。 */
export const USAGE_MAX_DAYS = 366;

/** 地址栏 `?period=2026-10` / `2026-10-01~2026-10-31`(`formatPeriodToken`);读不出来(脏链接)就是 null。 */
const periodUrlParam: UrlParam<PeriodValue | null> = {
  defaultValue: null,
  parse: (values) => parsePeriodToken(values[0], USAGE_PERIOD_GRANULARITIES),
  serialize: (value) => (value ? [formatPeriodToken(value)] : []),
  equals: (a, b) => (a && b ? formatPeriodToken(a) === formatPeriodToken(b) : a === b),
};

/** 预设周期的缺省天数(宿主不指定时)。 */
export const USAGE_DEFAULT_DAYS: UsageRangeDays = "30";

/** 地址栏 `?days=` 的状态定义,缺省天数由宿主按页签选(缺省值不写地址栏);`schema` 要引用稳定,所以每档只建一次。 */
function usageUrlStateOf(defaultDays: UsageRangeDays) {
  return {
    days: urlParam.enum(USAGE_RANGE_OPTIONS, defaultDays),
    period: periodUrlParam,
  };
}

const USAGE_URL_STATES = {
  "7": usageUrlStateOf("7"),
  "30": usageUrlStateOf("30"),
  "90": usageUrlStateOf("90"),
} as const;

/** `defaultDays` 对应的地址栏状态定义(引用稳定,可直接交给 `useUrlState`)。 */
export function usageUrlState(defaultDays: UsageRangeDays = USAGE_DEFAULT_DAYS) {
  // 非预设值(JS 宿主、字符串转型)退回 30 天,不抛错。
  return USAGE_URL_STATES[defaultDays] ?? USAGE_URL_STATES[USAGE_DEFAULT_DAYS];
}

/** 地址栏 `?days=7`(缺省 30 天不写)与自定义周期 `?period=`;有 `period` 时以它为准。 */
export const USAGE_URL_STATE = usageUrlState();

/** 某时刻在报表时区下的日历日。 */
export function reportDay(now: Date): string {
  return zonedDay(now, REPORT_TZ);
}

/** 近 `days` 天(含今天)的查询区间:`to` = 报表时区的今天,`from` = 往前 `days − 1` 天。 */
export function usageRange(days: number, now: Date): UsageRangeQuery {
  return usageRangeEnding(days, reportDay(now));
}

/** 截至 `today`(含)的近 `days` 天。 */
export function usageRangeEnding(days: number, today: string): UsageRangeQuery {
  return { from: addDays(today, 1 - Math.max(1, Math.floor(days))), to: today };
}

/**
 * 自定义周期收敛到可查的范围:首日晚于今天的丢掉(null);日期区间的末日晚于今天时收到今天,
 * 超过 `USAGE_MAX_DAYS` 天时保留末日、首日往后挪(粒度变为区间,选择器显示的就是实际所查)。月 / 周不会超长。
 */
export function clampUsagePeriod(period: PeriodValue | null, today: string): PeriodValue | null {
  if (!period || period.from > today) return null;
  const to = period.to < today ? period.to : today;
  const earliest = addDays(to, 1 - USAGE_MAX_DAYS);
  if (period.from < earliest) return { granularity: "range", from: earliest, to };
  return period.granularity === "range" && to !== period.to ? { ...period, to } : period;
}

/** 自定义周期的查询区间:末日不晚于今天(当月 / 当周没过完时查到今天)。 */
export function usagePeriodRange(period: PeriodValue, today: string): UsageRangeQuery {
  return { from: period.from, to: period.to < today ? period.to : today };
}

/** 相对上一周期的变化比值(`0.12` = +12%);上一周期为 0 时没有可比基数,返回 null。 */
export function kpiDelta(kpi: UsageKpi): number | null {
  if (!Number.isFinite(kpi.value) || !Number.isFinite(kpi.prev) || kpi.prev === 0) return null;
  return (kpi.value - kpi.prev) / kpi.prev;
}

const HOUR = 3600;

/** 秒 → 小时,一位小数。 */
export function hoursOf(seconds: number): number {
  return Math.round(seconds / (HOUR / 10)) / 10;
}

/** 区间最后一天就是 `asOf` 那天(报表时区)时,这一天还没过完:图上从它起标「未完成期」。 */
export function incompleteFrom(range: Pick<UsageRange, "to">, asOf: string | null | undefined): string | undefined {
  if (!asOf) return undefined;
  const at = new Date(asOf);
  if (Number.isNaN(at.getTime())) return undefined;
  return reportDay(at) === range.to ? range.to : undefined;
}

export type UsageTrendMetric = "people" | "pageViews" | "visibleSeconds";
export const USAGE_TREND_METRICS: readonly UsageTrendMetric[] = ["people", "pageViews", "visibleSeconds"];

/** 每日柱:人数 / 次数原值,使用时长换成小时(一位小数)。 */
export function dailyPoints(daily: readonly UsageDay[], metric: UsageTrendMetric): ChartPoint[] {
  return daily.map((day) => ({ label: day.day, value: metric === "visibleSeconds" ? hoursOf(day.visibleSeconds) : day[metric] }));
}

/** 有访问的天数。 */
export function activeDaysOf(daily: readonly UsageDay[]): number {
  return daily.filter((day) => day.pageViews > 0).length;
}

/** 热力格:行 = 周一 … 周日(0–6),列 = 小时,值 = 使用时长(秒)。 */
export function heatCells(heatmap: readonly UsageHeatCell[]): HeatmapCell[] {
  return heatmap
    .filter((cell) => cell.weekday >= 1 && cell.weekday <= 7 && cell.hour >= 0 && cell.hour <= 23)
    .map((cell) => ({ row: cell.weekday - 1, col: cell.hour, value: cell.visibleSeconds }));
}

/** 按 (行, 列) 找回原始格(提示框要人数)。 */
export function heatLookup(heatmap: readonly UsageHeatCell[]): (row: number, col: number) => UsageHeatCell | undefined {
  const byKey = new Map(heatmap.map((cell) => [`${cell.weekday - 1}:${cell.hour}`, cell]));
  return (row, col) => byKey.get(`${row}:${col}`);
}

/** 使用时长最多的一格;全为 0 时 null。 */
export function heatPeak(heatmap: readonly UsageHeatCell[]): UsageHeatCell | null {
  return heatmap.reduce<UsageHeatCell | null>((top, cell) => (cell.visibleSeconds > (top?.visibleSeconds ?? 0) ? cell : top), null);
}

/** `9` → `09:00`。 */
export function hourText(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

/** 页面名:宿主给了名字就名字在上、路径在下;没有名字只写路径。 */
export function pageText(path: string, pageLabel?: (path: string) => string | null): { primary: string; secondary: string | null } {
  const label = pageLabel?.(path) ?? null;
  return label ? { primary: label, secondary: path } : { primary: path, secondary: null };
}

/** 区间内没有任何访问:整页只画一个空态。 */
export function isEmptyUsage(report: { kpis: { pageViews: UsageKpi }; people?: readonly unknown[] }): boolean {
  return report.kpis.pageViews.value === 0 && (report.people?.length ?? 0) === 0;
}

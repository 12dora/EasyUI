// 纯函数,不带 "use client":服务端组件也可直接调用。
// 日期一律按业务时区(默认 Asia/Shanghai)格式化,不依赖浏览器本地时区;非法输入回落 fallback,绝不抛错。
import { addDays, APP_TIME_ZONE, isIsoDay, SYSTEM_CLOCK, zonedDay, type AppClock } from "./clock-core";
import { isChineseLocale } from "./label-locale";
import { parseDataTime, safeLocale, safeTimeZone, wallTimeParts, zonedParts, type ZonedParts } from "./primitives/data-as-of-format";

export type DateInput = string | number | Date | null | undefined;

export interface DateFormatOptions {
  /** 默认 APP_TIME_ZONE。 */
  timeZone?: string;
  /** 输入无法解析时的占位,默认「—」。 */
  fallback?: string;
}

const DEFAULT_FALLBACK = "—";

// 带 Z / 偏移的绝对时刻;偏移规范成 ±hh:mm,Safari 等引擎才认。
const ABSOLUTE_TIME = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}(?::?\d{2})?)$/i;

function normalizeOffset(offset: string): string {
  if (offset.toUpperCase() === "Z") return "Z";
  const digits = offset.replace(":", "");
  return `${digits.slice(0, 3)}:${digits.slice(3) || "00"}`;
}

function parseAbsolute(text: string): Date | null {
  const match = ABSOLUTE_TIME.exec(text);
  // 先按日历 / 时钟真值校验:V8 会把 2026-02-30T10:00Z 悄悄进位成 3 月 2 日,与无偏移路径保持一致地拒绝。
  if (!match || !wallTimeParts(`${match[1]}T${match[2]}`)) return null;
  const time = new Date(`${match[1]}T${match[2]}${normalizeOffset(match[3])}`);
  return Number.isNaN(time.getTime()) ? null : time;
}

function validDate(date: Date): Date | null {
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * 统一解析:YYYY-MM-DD 取该日 0 点;无偏移的 `YYYY-MM-DD[T ]HH:mm[:ss]` 是 timeZone 的墙上时间;
 * 带 Z / 偏移的是绝对时刻;number 是毫秒时间戳。其他字符串(如「10/17/2026」,各引擎解释不一)一律视为非法。
 */
export function toInstant(value: DateInput, timeZone: string = APP_TIME_ZONE): Date | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return validDate(new Date(value.getTime()));
  if (typeof value === "number") return Number.isFinite(value) ? validDate(new Date(value)) : null;
  const text = value.trim();
  if (wallTimeParts(text)) return parseDataTime(text, safeTimeZone(timeZone));
  return parseAbsolute(text);
}

/** 日期纯字符串不经任何时区换算,保证 2026-10-17 在任何时区都是 2026-10-17。 */
function resolveParts(value: DateInput, timeZone: string | undefined): ZonedParts | null {
  if (typeof value === "string") {
    const wall = wallTimeParts(value.trim());
    if (wall) return wall;
  }
  const zone = safeTimeZone(timeZone);
  const instant = toInstant(value, zone);
  return instant ? zonedParts(instant, zone) : null;
}

function render(value: DateInput, options: DateFormatOptions | undefined, build: (p: ZonedParts) => string): string {
  const parts = resolveParts(value, options?.timeZone);
  return parts ? build(parts) : (options?.fallback ?? DEFAULT_FALLBACK);
}

/** "2026-10-17" */
export function formatDate(value: DateInput, options?: DateFormatOptions): string {
  return render(value, options, (p) => `${p.year}-${p.month}-${p.day}`);
}

function clockText(p: ZonedParts, seconds: boolean | undefined): string {
  return seconds ? `${p.hour}:${p.minute}:${p.second}` : `${p.hour}:${p.minute}`;
}

/** "2026-10-17 14:05";seconds 为真时 "2026-10-17 14:05:09"。 */
export function formatDateTime(value: DateInput, options?: DateFormatOptions & { seconds?: boolean }): string {
  return render(value, options, (p) => `${p.year}-${p.month}-${p.day} ${clockText(p, options?.seconds)}`);
}

/** "14:05";seconds 为真时 "14:05:09"。 */
export function formatTime(value: DateInput, options?: DateFormatOptions & { seconds?: boolean }): string {
  return render(value, options, (p) => clockText(p, options?.seconds));
}

/** "2026-10"。 */
export function formatMonth(value: DateInput, options?: DateFormatOptions): string {
  return render(value, options, (p) => `${p.year}-${p.month}`);
}

export interface DateLabelOptions extends DateFormatOptions {
  locale?: string;
  /** auto:与 clock.today() 同年则省略年份;always / never 强制。 */
  year?: "auto" | "always" | "never";
  /**
   * auto 判断「今年」所用的时钟,默认 SYSTEM_CLOCK;处于 AppClockProvider 下的客户端代码传 `clock: useAppClock()`。
   * 「今年」按 timeZone 取,与被格式化的值同一时区。
   */
  clock?: AppClock;
  /** 直接给定「今年」(优先于 clock);表格列在循环外算一次传入,省去逐格取时钟。 */
  currentYear?: number;
}

const labelFormatters = new Map<string, Intl.DateTimeFormat>();

/** 按 locale 缓存;按 UTC 格式化一个由年月日拼出的 UTC 日期,避免再被时区挪一天。 */
function labelFormatter(locale: string, withYear: boolean): Intl.DateTimeFormat {
  const key = `${locale}|${withYear}`;
  let fmt = labelFormatters.get(key);
  if (!fmt) {
    // 中文 long 月份得「10月17日」(numeric 会退化成「10/17」),其他语言用缩写「Oct 17」。
    const month = isChineseLocale(locale) ? "long" : "short";
    fmt = new Intl.DateTimeFormat(locale, { timeZone: "UTC", month, day: "numeric", year: withYear ? "numeric" : undefined });
    labelFormatters.set(key, fmt);
  }
  return fmt;
}

function showYear(p: ZonedParts, options: DateLabelOptions | undefined): boolean {
  const mode = options?.year ?? "auto";
  if (mode !== "auto") return mode === "always";
  const current = options?.currentYear ?? Number(zonedDay((options?.clock ?? SYSTEM_CLOCK).now(), safeTimeZone(options?.timeZone)).slice(0, 4));
  return Number(p.year) !== current;
}

/** 短日期标签:zh「10月17日」/「2025年10月17日」,en「Oct 17」/「Oct 17, 2025」。 */
export function formatDateLabel(value: DateInput, options?: DateLabelOptions): string {
  return render(value, options, (p) => {
    const day = new Date(Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day)));
    return labelFormatter(safeLocale(options?.locale), showYear(p, options)).format(day);
  });
}

export type DatePresetId =
  | "today"
  | "yesterday"
  | "last7Days"
  | "last30Days"
  | "thisWeek"
  | "lastWeek"
  | "thisMonth"
  | "lastMonth"
  | "thisQuarter"
  | "lastQuarter"
  | "thisYear"
  | "lastYear"
  | "last12Months";

export const DATE_PRESET_IDS: readonly DatePresetId[] = [
  "today",
  "yesterday",
  "last7Days",
  "last30Days",
  "thisWeek",
  "lastWeek",
  "thisMonth",
  "lastMonth",
  "thisQuarter",
  "lastQuarter",
  "thisYear",
  "lastYear",
  "last12Months",
];

/** 闭区间,两端均为 YYYY-MM-DD。 */
export interface DayRange {
  from: string;
  to: string;
}

const pad2 = (n: number): string => String(n).padStart(2, "0");

/** 年 + 月(1–12)的整月区间;月份可越界(0 = 上年 12 月,13 = 次年 1 月),由 Date.UTC 进位。 */
function monthsRange(year: number, firstMonth: number, monthCount: number): DayRange {
  const first = new Date(Date.UTC(year, firstMonth - 1, 1));
  const last = new Date(Date.UTC(year, firstMonth - 1 + monthCount, 0));
  const text = (d: Date) => `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
  return { from: text(first), to: text(last) };
}

/** 周一为一周首日,返回含 today 的周一与周日。 */
function weekRange(today: string, weeksBack: number): DayRange {
  const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  const monday = addDays(today, -weekday - 7 * weeksBack);
  return { from: monday, to: addDays(monday, 6) };
}

/** 整月类预设 → [起始月(相对今年,1 = 1 月,可越界), 月数]。季度按日历季对齐。 */
function calendarMonths(id: DatePresetId, month: number): [number, number] {
  const quarter = Math.floor((month - 1) / 3) * 3 + 1;
  const months: Partial<Record<DatePresetId, [number, number]>> = {
    thisMonth: [month, 1],
    lastMonth: [month - 1, 1],
    thisQuarter: [quarter, 3],
    lastQuarter: [quarter - 3, 3],
    lastYear: [-11, 12],
    last12Months: [month - 11, 12],
  };
  return months[id] ?? [1, 12];
}

function calendarRange(id: DatePresetId, today: string): DayRange {
  const [first, count] = calendarMonths(id, Number(today.slice(5, 7)));
  const range = monthsRange(Number(today.slice(0, 4)), first, count);
  // 「近 12 个月」以今天结尾,不含本月未来的日子。
  return id === "last12Months" ? { from: range.from, to: today } : range;
}

/**
 * 日期预设 → 闭区间。周一至周日;季度为日历季;「本周 / 本月 / 本季 / 本年」取完整周期(含未来日),
 * 「上季度 / 上年」取上一个完整日历季 / 年,「近 7 / 30 天」以今天结尾(今天 − 6 … 今天),
 * 「近 12 个月」= 含本月在内的 12 个日历月:(本月 − 11)的 1 日 … 今天。今天取自 clock.today()。
 */
export function datePresetRange(id: DatePresetId, clock: AppClock = SYSTEM_CLOCK): DayRange {
  const today = clock.today();
  if (!isIsoDay(today)) throw new RangeError(`Invalid clock day: ${today}`);
  switch (id) {
    case "today":
      return { from: today, to: today };
    case "yesterday":
      return { from: addDays(today, -1), to: addDays(today, -1) };
    case "last7Days":
      return { from: addDays(today, -6), to: today };
    case "last30Days":
      return { from: addDays(today, -29), to: today };
    case "thisWeek":
      return weekRange(today, 0);
    case "lastWeek":
      return weekRange(today, 1);
    default:
      return calendarRange(id, today);
  }
}

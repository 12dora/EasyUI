/**
 * 期间(年 / 季 / 月 / 周 / 日期区间)的纯函数:取值、URL 串、可选范围。按 ISO 日期串计算,不拉 antd / dayjs,服务端可用。
 *
 * 值统一是 `{ granularity, from, to }`,`from` / `to` 为闭区间的 ISO 日期 `YYYY-MM-DD`(后端直接按日期区间查);
 * 写进 URL 用一个串:年 `2026`、季 `2026-Q3`、月 `2026-10`、周 `2026-W42`(ISO 周,周一起)、区间 `2026-10-01~2026-10-31`。
 */
import { isoWeekOf, isoWeekRange } from "./iso-week";

export type PeriodGranularity = "year" | "quarter" | "month" | "week" | "range";

export interface PeriodValue {
  readonly granularity: PeriodGranularity;
  /** 首日(含)`YYYY-MM-DD`。 */
  readonly from: string;
  /** 末日(含)`YYYY-MM-DD`。 */
  readonly to: string;
}

/** 缺省可选的粒度(年 / 季 / 月 / 周);日期区间按需加 `"range"`。 */
export const DEFAULT_PERIOD_GRANULARITIES: readonly PeriodGranularity[] = ["year", "quarter", "month", "week"];

const ALL_GRANULARITIES: readonly PeriodGranularity[] = [...DEFAULT_PERIOD_GRANULARITIES, "range"];
const ISO_DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad(n: number, width = 2): string {
  return String(n).padStart(width, "0");
}

/** 最早可用的年份:`Date.UTC` 把 0–99 年映射到 1900 年代,脏链接 `0050` 会变成一千九百年的查询区间。 */
const MIN_YEAR = 1000;

/** 严格解析 ISO 日期:`2026-02-30` 这类不存在的日期、1000 年之前的日期返回 null。 */
function parseDay(text: string): { year: number; month: number; day: number } | null {
  const match = ISO_DAY_RE.exec(text);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < MIN_YEAR) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? { year, month, day } : null;
}

function requireDay(text: string): { year: number; month: number; day: number } {
  const parsed = parseDay(text);
  if (!parsed) throw new Error(`Invalid ISO date: ${text}`);
  return parsed;
}

/** 某年某月(1–12)的首日 → 再往后 `months - 1` 个月的末日。 */
function monthSpan(year: number, month: number, months: number): { from: string; to: string } {
  const last = new Date(Date.UTC(year, month - 1 + months, 0));
  return { from: `${pad(year, 4)}-${pad(month)}-01`, to: `${pad(last.getUTCFullYear(), 4)}-${pad(last.getUTCMonth() + 1)}-${pad(last.getUTCDate())}` };
}

/** 某日(`YYYY-MM-DD`)所在的期间;`range` 为当天一天。日期无效时抛错。 */
export function periodOf(granularity: PeriodGranularity, day: string): PeriodValue {
  const { year, month } = requireDay(day);
  switch (granularity) {
    case "year":
      return { granularity, ...monthSpan(year, 1, 12) };
    case "quarter":
      return { granularity, ...monthSpan(year, Math.floor((month - 1) / 3) * 3 + 1, 3) };
    case "month":
      return { granularity, ...monthSpan(year, month, 1) };
    case "week": {
      const { start, end } = isoWeekRange(isoWeekOf(day));
      return { granularity, from: start, to: end };
    }
    default:
      return { granularity, from: day, to: day };
  }
}

/** 期间写进 URL 的串(见文件头)。 */
export function formatPeriodToken(value: PeriodValue): string {
  const year = value.from.slice(0, 4);
  switch (value.granularity) {
    case "year":
      return year;
    case "quarter":
      return `${year}-Q${Math.floor((Number(value.from.slice(5, 7)) - 1) / 3) + 1}`;
    case "month":
      return value.from.slice(0, 7);
    case "week":
      return isoWeekOf(value.from);
    default:
      return `${value.from}~${value.to}`;
  }
}

/** URL 串里的首日:日期无效(含 1000 年之前)返回 null,不抛错。 */
function tokenPeriod(granularity: PeriodGranularity, day: string): PeriodValue | null {
  return parseDay(day) ? periodOf(granularity, day) : null;
}

function parseWeek(token: string): PeriodValue | null {
  if (Number(token.slice(0, 4)) < MIN_YEAR) return null;
  try {
    const { start, end } = isoWeekRange(token);
    // 没有第 53 周的年份里 `W53` 会落到下一年的第 1 周:往返不一致即无效。
    return isoWeekOf(start) === token ? { granularity: "week", from: start, to: end } : null;
  } catch {
    return null;
  }
}

function parseRange(token: string): PeriodValue | null {
  const [from = "", to = ""] = token.split("~");
  return parseDay(from) && parseDay(to) && from <= to ? { granularity: "range", from, to } : null;
}

const TOKEN_PARSERS: ReadonlyArray<readonly [RegExp, (match: RegExpExecArray) => PeriodValue | null]> = [
  [/^(\d{4})$/, (m) => tokenPeriod("year", `${m[1]}-01-01`)],
  [/^(\d{4})-Q([1-4])$/, (m) => tokenPeriod("quarter", `${m[1]}-${pad((Number(m[2]) - 1) * 3 + 1)}-01`)],
  [/^(\d{4})-(0[1-9]|1[0-2])$/, (m) => tokenPeriod("month", `${m[1]}-${m[2]}-01`)],
  [/^\d{4}-W\d{2}$/, (m) => parseWeek(m[0])],
  [/^\d{4}-\d{2}-\d{2}~\d{4}-\d{2}-\d{2}$/, (m) => parseRange(m[0])],
];

/**
 * URL 串 → 期间;格式不对、日期无效或粒度不在 `granularities`(缺省全部)里时返回 null(脏链接按未选处理,不让页面崩溃)。
 */
export function parsePeriodToken(token: string | null | undefined, granularities: readonly PeriodGranularity[] = ALL_GRANULARITIES): PeriodValue | null {
  if (!token) return null;
  for (const [pattern, parse] of TOKEN_PARSERS) {
    const match = pattern.exec(token);
    if (!match) continue;
    const value = parse(match);
    return value && granularities.includes(value.granularity) ? value : null;
  }
  return null;
}

/** 某日所在的期间是否晚于 `max`(按首日比:当月 / 当周即使还没过完也可选)。 */
export function periodStartsAfter(granularity: PeriodGranularity, day: string, max: string): boolean {
  return periodOf(granularity, day).from > max;
}

/** 某日前后挪 `days` 天(`YYYY-MM-DD`)。 */
function shiftDay(day: string, days: number): string {
  const { year, month, day: date } = requireDay(day);
  const shifted = new Date(Date.UTC(year, month - 1, date + days));
  return `${pad(shifted.getUTCFullYear(), 4)}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`;
}

/**
 * 周留在锚点日所在的年:12-29 ~ 12-31 可能属于下一年的第 1 周、01-01 ~ 01-03 可能属于上一年的第 52 / 53 周,
 * 这时退(进)一周 —— 看 2025 年的人换到「周」落在 2025 年的最后一周,而不是「2026 第1周」。
 * 给了可选上限 `max` 且往后进的那一周晚于它开始时不进,留在锚点日所在的周:不选出一个不可选的周;没有上限时未来的周都可选,照常进。
 */
function weekInYearOf(day: string, max: string | undefined): PeriodValue {
  const week = periodOf("week", day);
  const weekYear = isoWeekOf(week.from).slice(0, 4);
  const year = day.slice(0, 4);
  if (weekYear === year) return week;
  if (weekYear > year) return periodOf("week", shiftDay(week.from, -1));
  const next = periodOf("week", shiftDay(week.to, 1));
  return max !== undefined && next.from > max ? week : next;
}

/**
 * 换粒度后的期间:换到区间沿用原首尾日;其余取原期间里最晚、且不晚于 `latest`(今天或可选上限)的那一天所在的新期间
 * —— 2026 年换「月」得到当月(或该年 12 月),不是 1 月;换到「周」时周不越出那一天所在的年,
 * 除非给了可选上限 `max` 且本年第 1 周晚于它才开始。
 */
export function switchPeriodGranularity(value: PeriodValue, next: PeriodGranularity, latest: string, max?: string): PeriodValue {
  if (next === "range") return { granularity: "range", from: value.from, to: value.to };
  const anchor = value.to <= latest ? value.to : latest < value.from ? value.from : latest;
  return next === "week" ? weekInYearOf(anchor, max) : periodOf(next, anchor);
}

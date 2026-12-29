/**
 * DateCalendar 的纯日期运算。日期一律是 `YYYY-MM-DD` 字符串;内部只用 UTC 毫秒做
 * 日历加减(不涉及时区换算),周一为一周第一天。
 */

export type CalendarView = "week" | "month";

export interface CalendarCell {
  readonly date: string;
  /** 月视图里是否属于当前月(前后补位的日子为 false);周视图恒为 true。 */
  readonly inPage: boolean;
}

export interface CalendarPage {
  readonly cells: readonly CalendarCell[];
  /** 本页范围(月视图为当月 1 日 – 月末,不含补位)。 */
  readonly start: string;
  readonly end: string;
  readonly year: number;
  readonly month: number;
}

const DAY_MS = 86_400_000;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function toUtc(date: string): number {
  const match = DATE_PATTERN.exec(date);
  if (!match) return Number.NaN;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function fromUtc(ms: number): string {
  const value = new Date(ms);
  const month = String(value.getUTCMonth() + 1).padStart(2, "0");
  const day = String(value.getUTCDate()).padStart(2, "0");
  return `${value.getUTCFullYear()}-${month}-${day}`;
}

export function isCalendarDate(date: string): boolean {
  const ms = toUtc(date);
  return Number.isFinite(ms) && fromUtc(ms) === date;
}

export function addDays(date: string, days: number): string {
  return fromUtc(toUtc(date) + days * DAY_MS);
}

/** 0 = 周一 … 6 = 周日。 */
export function mondayIndex(date: string): number {
  return (new Date(toUtc(date)).getUTCDay() + 6) % 7;
}

export function dayOfMonth(date: string): number {
  return Number(date.slice(8, 10));
}

export function weekStart(date: string): string {
  return addDays(date, -mondayIndex(date));
}

export function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

/** 当月 1 日挪 n 个月后的 1 日。 */
export function addMonths(date: string, months: number): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7)) - 1 + months;
  return fromUtc(Date.UTC(year, month, 1));
}

function monthEnd(date: string): string {
  return addDays(addMonths(date, 1), -1);
}

function weekPage(anchor: string): CalendarPage {
  const start = weekStart(anchor);
  const cells = Array.from({ length: 7 }, (_, index) => ({ date: addDays(start, index), inPage: true }));
  return { cells, start, end: addDays(start, 6), year: Number(start.slice(0, 4)), month: Number(start.slice(5, 7)) };
}

/** 月历:周一开头,前后用相邻月份的日期补满整周(5–6 行)。 */
function monthPage(anchor: string): CalendarPage {
  const start = monthStart(anchor);
  const end = monthEnd(anchor);
  const gridStart = weekStart(start);
  const gridEnd = addDays(weekStart(end), 6);
  const count = Math.round((toUtc(gridEnd) - toUtc(gridStart)) / DAY_MS) + 1;
  const cells = Array.from({ length: count }, (_, index) => {
    const date = addDays(gridStart, index);
    return { date, inPage: date >= start && date <= end };
  });
  return { cells, start, end, year: Number(start.slice(0, 4)), month: Number(start.slice(5, 7)) };
}

export function calendarPage(view: CalendarView, anchor: string): CalendarPage {
  return view === "week" ? weekPage(anchor) : monthPage(anchor);
}

/** 翻页后的锚点:周视图挪 7 天,月视图挪到相邻月的 1 日。 */
export function shiftAnchor(view: CalendarView, anchor: string, direction: -1 | 1): string {
  return view === "week" ? addDays(anchor, direction * 7) : addMonths(anchor, direction);
}

export function outOfRange(date: string, minDate?: string, maxDate?: string): boolean {
  return (minDate !== undefined && date < minDate) || (maxDate !== undefined && date > maxDate);
}

/** 相邻页是否整页落在 [minDate, maxDate] 之外(是则不能翻过去)。 */
export function canShift(
  view: CalendarView,
  anchor: string,
  direction: -1 | 1,
  minDate?: string,
  maxDate?: string,
): boolean {
  const page = calendarPage(view, shiftAnchor(view, anchor, direction));
  if (direction < 0) return minDate === undefined || page.end >= minDate;
  return maxDate === undefined || page.start <= maxDate;
}

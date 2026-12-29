/**
 * ISO 8601 周的纯函数工具:周一为一周首日,含该周周四的年份即周年份(「周四规则」)。
 * 周写作 `YYYY-Www`(如 `2026-W42`),日期写作 `YYYY-MM-DD`。全部按 UTC 日历计算,与时区无关。
 */

const DAY_MS = 86_400_000;
const ISO_WEEK_RE = /^(\d{4})-W(\d{2})$/;
const ISO_DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad(n: number, width = 2): string {
  return String(n).padStart(width, "0");
}

function parseDay(date: string): Date {
  const match = ISO_DAY_RE.exec(date);
  if (!match) throw new Error(`Invalid ISO date: ${date}`);
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

function formatDay(date: Date): string {
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function parseWeek(isoWeek: string): { year: number; week: number } {
  const match = ISO_WEEK_RE.exec(isoWeek);
  const week = Number(match?.[2]);
  if (!match || week < 1 || week > 53) throw new Error(`Invalid ISO week: ${isoWeek}`);
  return { year: Number(match[1]), week };
}

/** 周一 = 0 … 周日 = 6。 */
function isoWeekdayIndex(date: Date): number {
  return (date.getUTCDay() + 6) % 7;
}

/** 某周年份第 1 周的周一(即包含 1 月 4 日的那一周)。 */
function weekOneMonday(year: number): Date {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  return new Date(jan4.getTime() - isoWeekdayIndex(jan4) * DAY_MS);
}

function mondayOf(isoWeek: string): Date {
  const { year, week } = parseWeek(isoWeek);
  return new Date(weekOneMonday(year).getTime() + (week - 1) * 7 * DAY_MS);
}

/** 日期所在的 ISO 周,如 `2027-01-01` → `2026-W53`。 */
export function isoWeekOf(date: string): string {
  const day = parseDay(date);
  const thursday = new Date(day.getTime() + (3 - isoWeekdayIndex(day)) * DAY_MS);
  const year = thursday.getUTCFullYear();
  const week = Math.floor((thursday.getTime() - weekOneMonday(year).getTime()) / (7 * DAY_MS)) + 1;
  return `${pad(year, 4)}-W${pad(week)}`;
}

/** ISO 周的首尾日期(周一 / 周日)。 */
export function isoWeekRange(isoWeek: string): { start: string; end: string } {
  const monday = mondayOf(isoWeek);
  return { start: formatDay(monday), end: formatDay(new Date(monday.getTime() + 6 * DAY_MS)) };
}

/** 前后平移若干周,跨年时周年份随之变化。 */
export function shiftIsoWeek(isoWeek: string, delta: number): string {
  return isoWeekOf(formatDay(new Date(mondayOf(isoWeek).getTime() + delta * 7 * DAY_MS)));
}

/** 比较两个 ISO 周:a 早于 b 为负,相同为 0,晚于为正。 */
export function compareIsoWeek(a: string, b: string): number {
  const left = parseWeek(a);
  const right = parseWeek(b);
  return left.year !== right.year ? left.year - right.year : left.week - right.week;
}

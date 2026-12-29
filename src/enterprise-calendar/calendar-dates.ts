/**
 * 日期运算:日期一律是纯 `YYYY-MM-DD` 字符串,经 `Date.UTC` 按日历日计算,不走本地时区解析
 * (`new Date("2026-10-01")` 之类在不同时区会差一天,这里一律不用)。
 */

export interface DateParts {
  year: number;
  month: number;
  day: number;
}

export function dateParts(date: string): DateParts {
  const [year, month, day] = date.split("-").map(Number);
  return { year: year ?? 0, month: month ?? 0, day: day ?? 0 };
}

const pad2 = (value: number): string => String(value).padStart(2, "0");

/** 年月日 → `YYYY-MM-DD`。 */
export function formatDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${pad2(month)}-${pad2(day)}`;
}

/** ISO 星期(周一 1 … 周日 7);与每周休息日的取值一致。 */
export function isoWeekday(date: string): number {
  const { year, month, day } = dateParts(date);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay() || 7;
}

/** 某月有几天(闰年二月 29)。 */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function addDays(date: string, days: number): string {
  const { year, month, day } = dateParts(date);
  const moved = new Date(Date.UTC(year, month - 1, day + days));
  return formatDate(moved.getUTCFullYear(), moved.getUTCMonth() + 1, moved.getUTCDate());
}

/** 两天相差几个日历日(与先后无关)。 */
export function daysApart(from: string, to: string): number {
  const at = (date: string) => {
    const { year, month, day } = dateParts(date);
    return Date.UTC(year, month - 1, day);
  };
  return Math.abs(at(to) - at(from)) / 86_400_000;
}

const ARROW_STEP: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/**
 * 月内的方向键:左右 ±1 天、上下 ±7 天(同一星期列),Home / End 到月初 / 月末;
 * 越出本月或不是导航键返回 `null`(不动)。`dates` 是本月有的日期(升序),`from` 是当前所在的那天。
 */
export function nextDay(dates: readonly string[], from: string, key: string): string | null {
  if (!dates.includes(from)) return null;
  if (key === "Home") return dates[0] ?? null;
  if (key === "End") return dates[dates.length - 1] ?? null;
  const step = ARROW_STEP[key];
  if (step === undefined) return null;
  const to = addDays(from, step);
  return dates.includes(to) ? to : null;
}

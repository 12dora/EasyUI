/**
 * DateCalendar 的双语默认文案(纯数据, 服务端也可 import)。
 * `DateCalendar` 按 组件 `locale` → `UiLocaleProvider` → 中文 取值, `labels` 逐键覆盖。
 */
import { EN_MONTHS_LONG, EN_MONTHS_SHORT, ZH_WEEKDAYS_SUN_FIRST } from "../calendar-names";
import type { BilingualLabels } from "../label-locale";
import type { DateCalendarLabels } from "./date-calendar";

/** "2026-10-12" → { month: 10, day: 12 }。 */
function monthDay(iso: string): { month: number; day: number } {
  return { month: Number(iso.slice(5, 7)), day: Number(iso.slice(8, 10)) };
}

// 按 getUTCDay 顺序(周日起)。
const EN_WEEKDAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

/** ISO 日期的星期(0 = 周日);按 UTC 计算, 与时区无关。 */
function weekdayOf(iso: string): number {
  return new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)))).getUTCDay();
}

// 日期按钮的可访问名称:选中 / 今天 / 不可用已由 aria-pressed / aria-current / disabled 表达, 这里只读日期。
function zhDayLabel(date: string): string {
  const { month, day } = monthDay(date);
  return `${month}月${day}日 星期${ZH_WEEKDAYS_SUN_FIRST[weekdayOf(date)]}`;
}

function enDayLabel(date: string): string {
  const { month, day } = monthDay(date);
  return `${EN_WEEKDAYS_LONG[weekdayOf(date)]}, ${EN_MONTHS_LONG[month - 1] ?? month} ${day}`;
}

function enMonth(month: number): string {
  return EN_MONTHS_SHORT[month - 1] ?? String(month);
}

// 跨月的周两端都写月份, 避免「10月28日 – 3日」这种歧义。
function zhWeekTitle(start: string, end: string): string {
  const a = monthDay(start);
  const b = monthDay(end);
  const tail = a.month === b.month ? `${b.day}日` : `${b.month}月${b.day}日`;
  return `${a.month}月${a.day}日 – ${tail}`;
}

function enWeekTitle(start: string, end: string): string {
  const a = monthDay(start);
  const b = monthDay(end);
  const tail = a.month === b.month ? String(b.day) : `${enMonth(b.month)} ${b.day}`;
  return `${enMonth(a.month)} ${a.day} – ${tail}`;
}

const zhCN = {
  week: "周",
  month: "月",
  today: "今天",
  prev: "上一页",
  next: "下一页",
  weekdays: ["一", "二", "三", "四", "五", "六", "日"],
  monthTitle: (year, month) => `${year}年${month}月`,
  weekTitle: zhWeekTitle,
  dayLabel: zhDayLabel,
} satisfies DateCalendarLabels;

const en = {
  week: "Week",
  month: "Month",
  today: "Today",
  prev: "Previous",
  next: "Next",
  weekdays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  monthTitle: (year, month) => `${enMonth(month)} ${year}`,
  weekTitle: enWeekTitle,
  dayLabel: enDayLabel,
} satisfies DateCalendarLabels;

export const DATE_CALENDAR_LABEL_CATALOG: BilingualLabels<DateCalendarLabels> = { name: "dateCalendar", "zh-CN": zhCN, en };

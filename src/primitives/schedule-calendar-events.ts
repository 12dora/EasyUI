/**
 * ScheduleCalendar 的纯事项运算:事项按天分桶(跨天事项每天一枚)、月格子的「显示几枚 + 还有几项」。
 * `start` / `end` 为 `YYYY-MM-DD`、无偏移的墙上时间 `YYYY-MM-DDTHH:mm[:ss]`(按字面),
 * 或带 `Z` / 偏移的绝对时刻(换算到 `timeZone` 后再取日期与时刻);解析统一走 format-date。
 */
import { APP_TIME_ZONE } from "../clock-core";
import { formatDate, formatTime } from "../format-date";
import { addDays, isCalendarDate } from "./date-calendar-grid";
import type { StatusTone } from "./status-badge";

export interface ScheduleEvent {
  id: string;
  /** 开始:`YYYY-MM-DD`、`YYYY-MM-DDTHH:mm`(墙上时间),或带 `Z` / 偏移的时刻。 */
  start: string;
  /** 结束(含当天;正好 00:00 结束不占那一天);缺省 = 当天结束。跨天事项在经过的每一天各显示一枚。 */
  end?: string;
  title: string;
  /** 色调,与 `Badge` / `defineStatusMap` 同一套;缺省 neutral。 */
  tone?: StatusTone;
}

/** 某天的一枚事项:`continues` = 从前一天延续过来,`time` = 当天开始时刻(仅首日且带时刻时有)。 */
export interface ScheduleDayEvent {
  readonly event: ScheduleEvent;
  readonly date: string;
  readonly time: string | null;
  readonly continues: boolean;
}

const HAS_TIME = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/;

/** 一个时间点在 timeZone 下的日期与时刻;纯日期没有时刻,非法输入日期为空串。 */
function pointOf(value: string, timeZone: string): { date: string; time: string | null } {
  const options = { timeZone, fallback: "" };
  const date = formatDate(value, options);
  return { date, time: date && HAS_TIME.test(value.trim()) ? formatTime(value, options) : null };
}

function byStart(a: ScheduleDayEvent, b: ScheduleDayEvent): number {
  // 延续的跨天事项排在前面,其余按开始时刻;同时刻保持传入顺序(sort 稳定)。
  if (a.continues !== b.continues) return a.continues ? -1 : 1;
  return (a.time ?? "").localeCompare(b.time ?? "");
}

function pushDay(buckets: Map<string, ScheduleDayEvent[]>, item: ScheduleDayEvent): void {
  const list = buckets.get(item.date);
  if (list) list.push(item);
  else buckets.set(item.date, [item]);
}

/** 结束日:正好 00:00 结束的事项不占结束那一天。 */
function lastDay(end: string | undefined, timeZone: string): string | null {
  if (end === undefined) return null;
  const point = pointOf(end, timeZone);
  if (!isCalendarDate(point.date)) return null;
  return point.time === "00:00" ? addDays(point.date, -1) : point.date;
}

/** 事项占的日期段 [first, last] 与首日时刻;开始非法时为 null,结束非法或早于开始时按单日。 */
function eventSpan(event: ScheduleEvent, timeZone: string): { first: string; last: string; time: string | null } | null {
  const start = pointOf(event.start, timeZone);
  const first = start.date;
  if (!isCalendarDate(first)) return null;
  const end = lastDay(event.end, timeZone);
  return { first, last: end !== null && end >= first ? end : first, time: start.time };
}

/** 只为 [rangeStart, rangeEnd] 内的日子分桶;非法开始的事项跳过。带偏移的时刻按 `timeZone`(默认 APP_TIME_ZONE)归日。 */
export function bucketEvents(
  events: readonly ScheduleEvent[],
  rangeStart: string,
  rangeEnd: string,
  timeZone: string = APP_TIME_ZONE,
): Map<string, ScheduleDayEvent[]> {
  const buckets = new Map<string, ScheduleDayEvent[]>();
  for (const event of events) {
    const span = eventSpan(event, timeZone);
    if (!span) continue;
    const stop = span.last > rangeEnd ? rangeEnd : span.last;
    for (let date = span.first < rangeStart ? rangeStart : span.first; date <= stop; date = addDays(date, 1)) {
      const continues = date !== span.first;
      pushDay(buckets, { event, date, time: continues ? null : span.time, continues });
    }
  }
  for (const list of buckets.values()) list.sort(byStart);
  return buckets;
}

/** 月格子最多 `max` 行:放得下全放;放不下时留一行给「+k」,显示 max - 1 枚。 */
export function splitVisible<T>(items: readonly T[], max: number): { visible: readonly T[]; hidden: number } {
  const limit = Math.max(1, Math.floor(max));
  if (items.length <= limit) return { visible: items, hidden: 0 };
  const shown = limit - 1;
  return { visible: items.slice(0, shown), hidden: items.length - shown };
}

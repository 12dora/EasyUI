import type { ReactNode } from "react";
import { isoWeekday } from "./calendar-dates";
import type { CalendarDayKind, CompanyCalendarDay } from "./types";

/** 日期选择器里标出的两种日子:放假、调休上班(如单休公司的周日)。 */
export type CompanyCalendarMark = "holiday" | "extra";

export interface CompanyCalendarMarkerOptions {
  /** 每周休息日(ISO 星期,1 = 周一 … 7 = 周日):用来认出「调休上班」,并补出 `days` 没写的日子的状态。 */
  restWeekdays?: readonly number[];
}

/** `renderMarker` 用的函数,附带按日期查状态的 `kindOf` / `markOf`。 */
export interface CompanyCalendarMarker {
  (date: string): ReactNode;
  /** 当天的状态:`days` 里有就用它,没有则按每周休息日推出;`days` 没有且没给每周休息日为 `null`。 */
  kindOf(date: string): CalendarDayKind | null;
  /** 当天要不要标:放假 / 调休上班,其余为 `null`。 */
  markOf(date: string): CompanyCalendarMark | null;
}

const DOT_CLASS: Readonly<Record<CompanyCalendarMark, string>> = {
  holiday: "block size-1 rounded-full bg-[rgb(var(--evergreen))]",
  extra: "block size-1 rounded-full bg-[rgb(var(--status-pending))]",
};

/**
 * 日期选择器 / `DateCalendar` 的日期标记:放假的日子标一个绿点,调休上班的日子标一个琥珀点,其余不标。
 * 当 `renderMarker` 用:`<DateCalendar renderMarker={companyCalendarMarker(days, { restWeekdays })} />`;
 * 只要状态时用 `.kindOf(date)` / `.markOf(date)`(如禁用或另行着色)。纯数据到节点,不依赖 antd。
 */
export function companyCalendarMarker(days: readonly CompanyCalendarDay[], options: CompanyCalendarMarkerOptions = {}): CompanyCalendarMarker {
  const restWeekdays = options.restWeekdays;
  const byDate = new Map<string, CalendarDayKind>();
  for (const day of days) byDate.set(day.date, day.kind);
  const kindOf = (date: string): CalendarDayKind | null => {
    const given = byDate.get(date);
    if (given) return given;
    if (!restWeekdays) return null;
    return restWeekdays.includes(isoWeekday(date)) ? "rest" : "workday";
  };
  const markOf = (date: string): CompanyCalendarMark | null => {
    const kind = kindOf(date);
    if (kind === "holiday") return "holiday";
    if (kind === "workday" && restWeekdays?.includes(isoWeekday(date))) return "extra";
    return null;
  };
  const render = (date: string): ReactNode => {
    const mark = markOf(date);
    return mark ? <span className={DOT_CLASS[mark]} data-part="calendar-marker" data-mark={mark} aria-hidden="true" /> : null;
  };
  return Object.assign(render, { kindOf, markOf });
}

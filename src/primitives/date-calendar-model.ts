"use client";

import { useId, type ReactNode } from "react";

import { useMotion, type MotionProp } from "../motion-policy";
import type { DateCalendarLabels, DateCalendarRange, DateCalendarView } from "./date-calendar";
import { calendarPage, canShift, outOfRange, shiftAnchor, type CalendarPage } from "./date-calendar-grid";
import { useAnchor, useRangeReport } from "./date-calendar-hooks";
import type { CalendarDay, DayRenderContext } from "./date-calendar-parts";

/** DateCalendar / ScheduleCalendar 共用的输入:选中日、视图、范围限制与标记。 */
export interface CalendarModelInput {
  value: string;
  onChange(date: string): void;
  view: DateCalendarView;
  today: string | null;
  maxDate?: string;
  minDate?: string;
  isDisabled?(date: string): boolean;
  renderMarker?(date: string): ReactNode;
  labels: DateCalendarLabels;
  motion?: MotionProp;
  testId?: string;
  onRangeChange?(range: DateCalendarRange): void;
  /** 视图已确定才上报范围(缺省 true);ScheduleCalendar 在紧凑布局未知的水合帧里传 false。 */
  rangeReady?: boolean;
}

/** CalendarHeader 需要的翻页 / 回今天状态。 */
export interface CalendarHeaderState {
  title: string;
  canPrev: boolean;
  canNext: boolean;
  todayEnabled: boolean;
  onShift(direction: -1 | 1): void;
  onToday(): void;
  sub(suffix: string): string | undefined;
}

export interface CalendarModel {
  page: CalendarPage;
  days: CalendarDay[];
  title: string;
  context: DayRenderContext;
  header: CalendarHeaderState;
  sub(suffix: string): string | undefined;
}

function buildDays(page: CalendarPage, input: CalendarModelInput, disabledDate: (date: string) => boolean): CalendarDay[] {
  return page.cells.map((cell, index) => ({
    date: cell.date,
    inPage: cell.inPage,
    weekday: input.labels.weekdays[index % 7],
    selected: cell.date === input.value,
    isToday: input.today !== null && cell.date === input.today,
    disabled: disabledDate(cell.date),
    marker: input.renderMarker?.(cell.date),
  }));
}

/** 键盘停靠点:选中日在本页且可用时是它,否则本页第一个可用的日子(页外补位日也可)。 */
function focusDateOf(days: readonly CalendarDay[], value: string): string {
  const usable = days.filter((day) => !day.disabled);
  const selected = usable.find((day) => day.date === value);
  return (selected ?? usable.find((day) => day.inPage) ?? usable[0] ?? days[0]).date;
}

/** 显示页锚点、格子状态、标题与翻页:周一开头,翻页只移动显示页,不改选中日期。 */
export function useCalendarModel(input: CalendarModelInput): CalendarModel {
  const { value, onChange, view, today, maxDate, minDate, isDisabled, labels, testId } = input;
  const [anchor, setAnchor] = useAnchor(value, view);
  const pillMotion = useMotion("state", input.motion);
  const pillId = `${useId()}-pill`;
  const page = calendarPage(view, anchor);
  useRangeReport({ start: page.cells[0].date, end: page.cells[page.cells.length - 1].date, view }, input.onRangeChange, input.rangeReady ?? true);
  const disabledDate = (date: string) => outOfRange(date, minDate, maxDate) || Boolean(isDisabled?.(date));
  const title = view === "week" ? labels.weekTitle(page.start, page.end) : labels.monthTitle(page.year, page.month);
  const sub = (suffix: string) => (testId ? `${testId}-${suffix}` : undefined);
  const onToday = () => {
    if (today === null) return;
    setAnchor(today);
    if (!disabledDate(today)) onChange(today);
  };
  const days = buildDays(page, input, disabledDate);
  return {
    page,
    days,
    title,
    context: { pillId, pillMotion, testId, focusDate: focusDateOf(days, value), dayLabel: labels.dayLabel, onSelect: onChange },
    sub,
    header: {
      title,
      canPrev: canShift(view, anchor, -1, minDate, maxDate),
      canNext: canShift(view, anchor, 1, minDate, maxDate),
      todayEnabled: today !== null,
      onShift: (direction) => setAnchor(shiftAnchor(view, anchor, direction)),
      onToday,
      sub,
    },
  };
}

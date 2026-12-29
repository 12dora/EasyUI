"use client";

import type { UiLocale } from "../label-locale";
import type { ReactNode } from "react";

import type { MotionProp } from "../motion-policy";
import { useDefaultLabels } from "../use-default-labels";
import { dayOfMonth } from "./date-calendar-grid";
import { CalendarHeader, WeekdayRow } from "./date-calendar-header";
import { DATE_CALENDAR_LABEL_CATALOG } from "./date-calendar-labels";
import { useCalendarModel } from "./date-calendar-model";
import {
  SelectedPill,
  dayButtonProps,
  dayStateClass,
  type CalendarDay,
  type DayRenderContext,
} from "./date-calendar-parts";
import { WeekAgenda } from "./date-calendar-week";

export { DATE_CALENDAR_LABEL_CATALOG } from "./date-calendar-labels";
export { CalendarViewSwitch, type CalendarViewSwitchProps } from "./date-calendar-header";

export type DateCalendarView = "week" | "month";

export interface DateCalendarLabels {
  week: string;
  month: string;
  today: string;
  /** aria: 上一页 */
  prev: string;
  /** aria: 下一页 */
  next: string;
  /** 周一 … 周日 */
  weekdays: readonly [string, string, string, string, string, string, string];
  /** Title for month view, e.g. (2026, 10) → 「2026年10月」. */
  monthTitle(year: number, month: number): string;
  /** Title for week view, e.g. ("2026-10-12","2026-10-18") → 「10月12日 – 18日」. */
  weekTitle(start: string, end: string): string;
  /** Accessible name of a day button, e.g. "2026-10-18" → 「10月18日 星期六」/ "Saturday, October 18". */
  dayLabel(date: string): string;
}

export interface DateCalendarProps {
  value: string;
  onChange(date: string): void;
  /** 视图(受控)。 */
  view: DateCalendarView;
  onViewChange(view: DateCalendarView): void;
  /** 在标题行画周 / 月切换(缺省 true);false 时宿主把 `CalendarViewSwitch` 放到筛选行的显示方式位(`FilterBar trailing`),仍用 `view` / `onViewChange` 驱动。 */
  viewSwitch?: boolean;
  /** Local today; null before hydration (no today highlight, no today button action). */
  today: string | null;
  /** Dates after maxDate / before minDate are disabled and navigation stops there. */
  maxDate?: string;
  minDate?: string;
  isDisabled?(date: string): boolean;
  /** Small marker under the day number (dot / check). */
  renderMarker?(date: string): ReactNode;
  /** 缺省取 `DATE_CALENDAR_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<DateCalendarLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /** Host content beside each day in the stretched week agenda (state, one-line summary); truncates. Only used when view="week" and fill. */
  renderDayDetail?(date: string): ReactNode;
  /** Be h-full and lay out inside the parent: rows never grow to fill (month rows capped at 3.5rem, week = fixed 56px agenda rows); extra space stays below. */
  fill?: boolean;
  className?: string;
  testId?: string;
  /** 选中底色在格子间滑动:缺省跟随最近的 `<MotionPolicy>`;`"none"` 直接换位。 */
  motion?: MotionProp;
  /** Called on mount and whenever the displayed grid range changes (month view includes leading/trailing days). */
  onRangeChange?(range: DateCalendarRange): void;
}

export interface DateCalendarRange {
  start: string;
  end: string;
  view: DateCalendarView;
}

interface DayCellProps {
  day: CalendarDay;
  view: DateCalendarView;
  context: DayRenderContext;
}

function dayCellClass({ day, view }: DayCellProps): string {
  return `flex flex-col items-center justify-center gap-0.5 ${view === "week" ? "py-2" : "h-10"} ${dayStateClass(day)}`;
}

/** 网格格子 —— 紧凑周条:星期 / 日 / 标记;月视图:日 / 标记。 */
function DayCell(props: DayCellProps) {
  const { day, view, context } = props;
  const week = view === "week";
  return (
    <button {...dayButtonProps(day, context)} className={dayCellClass(props)}>
      {day.selected ? <SelectedPill pillId={context.pillId} motion={context.pillMotion} /> : null}
      {week ? <span className={`relative text-caption ${day.selected ? "text-on-action/80" : "text-ink-faint"}`}>{day.weekday}</span> : null}
      <span className={`relative leading-none ${week ? "text-section-title font-semibold" : "text-body"}`}>{dayOfMonth(day.date)}</span>
      <span aria-hidden="true" className="relative flex h-3 items-center justify-center">
        {day.marker}
      </span>
    </button>
  );
}

interface DayGridProps {
  days: readonly CalendarDay[];
  view: DateCalendarView;
  fill: boolean;
  label: string;
  context: DayRenderContext;
}

function DayGrid({ days, view, fill, label, context }: DayGridProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`grid grid-cols-7 gap-1 ${fill ? "auto-rows-[minmax(2.5rem,3.5rem)] [&>*]:h-full" : ""}`}
      data-test-id={context.testId ? `${context.testId}-grid` : undefined}
      data-layout="grid"
    >
      {days.map((day) => (
        <DayCell key={day.date} day={day} view={view} context={context} />
      ))}
    </div>
  );
}

interface CalendarBodyProps {
  view: DateCalendarView;
  fill: boolean;
  days: readonly CalendarDay[];
  title: string;
  labels: DateCalendarLabels;
  context: DayRenderContext;
  renderDayDetail?(date: string): ReactNode;
}

/** 月视图带星期表头;周视图撑满高度时改为 7 行议程,否则为紧凑单行。 */
export function CalendarBody({ view, fill, days, title, labels, context, renderDayDetail }: CalendarBodyProps) {
  if (view === "week" && fill) return <WeekAgenda days={days} label={title} context={context} renderDayDetail={renderDayDetail} />;
  return (
    <>
      {view === "month" ? <WeekdayRow weekdays={labels.weekdays} /> : null}
      <DayGrid days={days} view={view} fill={fill} label={title} context={context} />
    </>
  );
}

/** 周 / 月一体的日历:周一开头,翻页只移动显示页,不改选中日期。 */
export function DateCalendar(props: DateCalendarProps) {
  const { view, onViewChange, viewSwitch, fill = false, className, testId } = props;
  const labels = useDefaultLabels(DATE_CALENDAR_LABEL_CATALOG, props.labels, props.locale);
  const model = useCalendarModel({ ...props, labels });
  return (
    <div className={`flex flex-col gap-2 ${fill ? "h-full min-h-0" : ""} ${className ?? ""}`} data-test-id={testId} data-view={view}>
      <CalendarHeader state={model.header} view={view} labels={labels} onViewChange={onViewChange} viewSwitch={viewSwitch} />
      <CalendarBody view={view} fill={fill} days={model.days} title={model.title} labels={labels} context={model.context} renderDayDetail={props.renderDayDetail} />
    </div>
  );
}

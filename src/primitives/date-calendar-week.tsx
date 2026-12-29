"use client";

import type { ReactNode } from "react";

import { dayOfMonth } from "./date-calendar-grid";
import {
  FOCUS_RING,
  SelectedPill,
  TODAY_RING,
  dayButtonProps,
  type CalendarDay,
  type DayRenderContext,
} from "./date-calendar-parts";

interface AgendaRowProps {
  day: CalendarDay;
  detail: ReactNode;
  context: DayRenderContext;
}

function rowClass(day: CalendarDay): string {
  return [
    "group flex h-14 shrink-0 items-center px-1.5 text-left transition-colors",
    FOCUS_RING,
    day.disabled ? "cursor-not-allowed opacity-35" : "hover:bg-ink/[0.04]",
  ].join(" ");
}

function dateBlockClass(day: CalendarDay): string {
  const ring = day.isToday && !day.selected ? TODAY_RING : "";
  return `relative flex w-12 shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 tabular-nums ${ring}`;
}

/** 日期块与摘要之间的竖发丝线,两侧约 12px;上下略收,不与行间线交叉成十字。 */
function DayRule() {
  return <span aria-hidden="true" className="mx-3 my-2 w-px shrink-0 self-stretch bg-hairline" data-part="agenda-separator" />;
}

/** 左侧日期块:星期 + 日,选中时 action 底。 */
function DateBlock({ day, context }: { day: CalendarDay; context: DayRenderContext }) {
  return (
    <>
      {day.selected ? <SelectedPill pillId={context.pillId} motion={context.pillMotion} /> : null}
      <span className={`relative text-caption ${day.selected ? "text-on-action/80" : "text-ink-faint"}`}>{day.weekday}</span>
      <span className={`relative text-section-title font-semibold leading-none ${day.selected ? "text-on-action" : "text-ink"}`}>
        {dayOfMonth(day.date)}
      </span>
    </>
  );
}

/**
 * 详情里有可点的内容(日程事项)时整行不能是按钮:日期块单独做按钮,右侧事项区自上而下排列、行高随内容增长(至少 56px)。
 */
function InteractiveAgendaRow({ day, detail, context }: AgendaRowProps) {
  return (
    <div className="flex min-h-14 shrink-0 items-start px-1.5 py-1" data-part="agenda-row" data-test-id={context.testId ? `${context.testId}-row-${day.date}` : undefined}>
      <button {...dayButtonProps(day, context)} className={`${dateBlockClass(day)} ${FOCUS_RING} ${day.disabled ? "cursor-not-allowed opacity-35" : "hover:bg-ink/[0.04]"}`}>
        <DateBlock day={day} context={context} />
      </button>
      <DayRule />
      <div className="flex min-w-0 flex-1 flex-col gap-1 self-center py-1">{detail}</div>
    </div>
  );
}

/** 一行一天:左侧星期 + 日(选中时 action 底),右侧宿主给的当日摘要与标记。 */
function AgendaRow({ day, detail, context }: AgendaRowProps) {
  return (
    <button {...dayButtonProps(day, context)} className={rowClass(day)} data-part="agenda-row">
      <span className={dateBlockClass(day)}>
        <DateBlock day={day} context={context} />
      </span>
      <DayRule />
      <span className="min-w-0 flex-1 truncate text-body text-ink-soft">{detail}</span>
      <span aria-hidden="true" className="ms-3 flex h-3 shrink-0 items-center">
        {day.marker}
      </span>
    </button>
  );
}

interface WeekAgendaProps {
  days: readonly CalendarDay[];
  label: string;
  context: DayRenderContext;
  renderDayDetail?(date: string): ReactNode;
  /** 详情含按钮等可交互内容(ScheduleCalendar 的事项):行不再整体可点,改为日期块是按钮。 */
  interactiveDetail?: boolean;
}

/** 周议程:7 行从顶部排列(摘要行固定 56px,事项行至少 56px、随内容增长),多余空间留在下方，从不随父容器拉伸。 */
export function WeekAgenda({ days, label, context, renderDayDetail, interactiveDetail = false }: WeekAgendaProps) {
  const Row = interactiveDetail ? InteractiveAgendaRow : AgendaRow;
  return (
    <div
      role="group"
      aria-label={label}
      className="flex min-h-0 flex-col justify-start divide-y divide-hairline"
      data-test-id={context.testId ? `${context.testId}-grid` : undefined}
      data-layout="agenda"
    >
      {days.map((day) => (
        <Row key={day.date} day={day} detail={renderDayDetail?.(day.date)} context={context} />
      ))}
    </div>
  );
}

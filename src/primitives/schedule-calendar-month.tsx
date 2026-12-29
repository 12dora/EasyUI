"use client";

import { useEffect, useRef, useState } from "react";

import type { MotionProp } from "../motion-policy";
import { AnchoredPopover } from "./anchored-popover";
import { dayOfMonth } from "./date-calendar-grid";
import { WeekdayRow } from "./date-calendar-header";
import { FOCUS_RING, SelectedPill, dayButtonProps, dayStateClass, type CalendarDay, type DayRenderContext } from "./date-calendar-parts";
import { HOVER_CARD_CLASS } from "./popover-timing";
import type { ScheduleCalendarLabels } from "./schedule-calendar";
import { splitVisible, type ScheduleDayEvent } from "./schedule-calendar-events";
import { DayEventList, EventChip, type ScheduleEventSlots } from "./schedule-calendar-parts";

const EMPTY: readonly ScheduleDayEvent[] = [];

function dayNumberClass(day: CalendarDay): string {
  return `flex size-6 shrink-0 items-center justify-center self-start text-body ${dayStateClass(day)}`;
}

interface MonthCellProps {
  day: CalendarDay;
  items: readonly ScheduleDayEvent[];
  maxEvents: number;
  labels: ScheduleCalendarLabels;
  context: DayRenderContext;
  slots: ScheduleEventSlots;
  moreOpen: boolean;
  onMore(date: string, anchor: HTMLElement): void;
}

const MORE_CLASS = `w-full truncate rounded-[var(--radius-control)] px-1 text-left text-caption text-ink-soft hover:bg-ink/[0.04] hover:text-ink ${FOCUS_RING}`;

/** 月格子:左上角日期(选中 / 今天),下面最多 maxEvents 行事项;放不下时最后一行是「还有 k 项」。 */
function MonthCell({ day, items, maxEvents, labels, context, slots, moreOpen, onMore }: MonthCellProps) {
  const { visible, hidden } = splitVisible(items, maxEvents);
  return (
    <div
      className={`flex min-h-24 min-w-0 flex-col gap-0.5 rounded-lg border border-ink/10 p-1 ${day.inPage ? "" : "bg-ink/[0.02]"}`}
      data-part="schedule-cell"
      data-in-page={String(day.inPage)}
      data-test-id={context.testId ? `${context.testId}-cell-${day.date}` : undefined}
    >
      <button {...dayButtonProps(day, context)} className={dayNumberClass(day)}>
        {day.selected ? <SelectedPill pillId={context.pillId} motion={context.pillMotion} /> : null}
        <span className="relative">{dayOfMonth(day.date)}</span>
      </button>
      {visible.map((item) => (
        <EventChip key={`${item.event.id}-${item.date}`} item={item} slots={slots} />
      ))}
      {hidden > 0 ? (
        <button
          type="button"
          className={MORE_CLASS}
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          onClick={(event) => onMore(day.date, event.currentTarget)}
          data-test-id={context.testId ? `${context.testId}-more-${day.date}` : undefined}
        >
          {labels.more(hidden)}
        </button>
      ) : null}
    </div>
  );
}

interface ScheduleMonthGridProps {
  days: readonly CalendarDay[];
  buckets: ReadonlyMap<string, readonly ScheduleDayEvent[]>;
  maxEvents: number;
  title: string;
  labels: ScheduleCalendarLabels;
  context: DayRenderContext;
  slots: ScheduleEventSlots;
  motion?: MotionProp;
}

/** 月视图(宽屏):星期表头 + 事项格子;「还有 k 项」打开锚定浮层列出当天全部事项,点事项后收起。 */
export function ScheduleMonthGrid({ days, buckets, maxEvents, title, labels, context, slots, motion }: ScheduleMonthGridProps) {
  const [moreDate, setMoreDate] = useState<string | null>(null);
  const anchorRef = useRef<HTMLElement | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // 打开后焦点移进浮层:第一枚事项按钮,没有按钮(纯展示)时落在浮层本身;关闭还焦由 AnchoredPopover 负责。
  useEffect(() => {
    if (moreDate === null) return;
    const panel = panelRef.current;
    (panel?.querySelector<HTMLElement>("button") ?? panel)?.focus();
  }, [moreDate]);
  const close = () => setMoreDate(null);
  const onMore = (date: string, anchor: HTMLElement) => {
    anchorRef.current = anchor;
    setMoreDate((current) => (current === date ? null : date));
  };
  const testId = context.testId;
  return (
    <>
      <WeekdayRow weekdays={labels.weekdays} />
      <div role="group" aria-label={title} className="grid grid-cols-7 gap-1" data-test-id={testId ? `${testId}-grid` : undefined} data-layout="schedule-month">
        {days.map((day) => (
          <MonthCell
            key={day.date}
            day={day}
            items={buckets.get(day.date) ?? EMPTY}
            maxEvents={maxEvents}
            labels={labels}
            context={context}
            slots={slots}
            moreOpen={moreDate === day.date}
            onMore={onMore}
          />
        ))}
      </div>
      <AnchoredPopover
        ref={panelRef}
        tabIndex={-1}
        open={moreDate !== null}
        anchorRef={anchorRef}
        onDismiss={close}
        motion={motion}
        role="dialog"
        aria-label={moreDate ? labels.dayTitle(moreDate) : undefined}
        className={`${HOVER_CARD_CLASS} flex min-w-56 flex-col gap-1`}
        testId={testId ? `${testId}-more-popover` : undefined}
      >
        {moreDate ? (
          <>
            <div className="mb-1 text-caption font-medium text-ink">{labels.dayTitle(moreDate)}</div>
            <DayEventList items={buckets.get(moreDate) ?? EMPTY} slots={slots} onAfterClick={close} />
          </>
        ) : null}
      </AnchoredPopover>
    </>
  );
}

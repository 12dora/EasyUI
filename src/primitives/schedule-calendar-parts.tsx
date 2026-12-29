"use client";

import type { ReactNode } from "react";

import type { DateCalendarView } from "./date-calendar";
import { FOCUS_RING } from "./date-calendar-parts";
import type { ScheduleDayEvent, ScheduleEvent } from "./schedule-calendar-events";
import { DOT_TONE } from "./list-row-leading";

/** `renderEvent` 拿到的上下文:当天日期、当天开始时刻、是否从前一天延续、当前视图。 */
export interface ScheduleEventRenderContext {
  date: string;
  time: string | null;
  continues: boolean;
  view: DateCalendarView;
}

/** 事项渲染与点击的共用配置(月格子、周议程、「+k」浮层、手机日列表共用)。 */
export interface ScheduleEventSlots {
  view: DateCalendarView;
  testId?: string;
  onEventClick?(event: ScheduleEvent, date: string): void;
  renderEvent?(event: ScheduleEvent, context: ScheduleEventRenderContext): ReactNode;
}

interface EventChipProps {
  item: ScheduleDayEvent;
  slots: ScheduleEventSlots;
  /** 列表里(周议程 / 浮层)在左侧显示开始时刻。 */
  withTime?: boolean;
  /** 点击后追加的动作(浮层里点完收起)。 */
  onAfterClick?(): void;
}

// 事项不是状态:色调只体现在左侧圆点,标题是普通文字。

function DefaultEvent({ event }: { event: ScheduleEvent }) {
  const tone = event.tone ?? "neutral";
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-caption text-ink" data-tone={tone}>
      <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${DOT_TONE[tone]}`} data-part="schedule-event-dot" />
      <span className="truncate">{event.title}</span>
    </span>
  );
}

const CHIP_CLASS = `flex w-full min-w-0 items-center gap-2 rounded-[var(--radius-control)] text-left ${FOCUS_RING}`;

function ChipBody({ item, slots, withTime }: Omit<EventChipProps, "onAfterClick">) {
  const { event, date, time, continues } = item;
  const content = slots.renderEvent ? (
    slots.renderEvent(event, { date, time, continues, view: slots.view })
  ) : (
    <DefaultEvent event={event} />
  );
  return (
    <>
      {withTime && time ? <span className="w-10 shrink-0 text-caption tabular-nums text-ink-faint">{time}</span> : null}
      <span className="flex min-w-0 flex-1">{content}</span>
    </>
  );
}

/** 一枚事项:有 `onEventClick` 时是按钮,否则是纯展示。跨天事项每天一枚,测试钩子带日期。 */
export function EventChip({ item, slots, withTime = false, onAfterClick }: EventChipProps) {
  const { event, date } = item;
  const common = {
    title: event.title,
    "data-part": "schedule-event",
    "data-event-id": event.id,
    "data-continues": String(item.continues),
    "data-test-id": slots.testId ? `${slots.testId}-event-${event.id}-${date}` : undefined,
  };
  const body = <ChipBody item={item} slots={slots} withTime={withTime} />;
  const onEventClick = slots.onEventClick;
  if (!onEventClick) return <span {...common} className="flex w-full min-w-0 items-center gap-2">{body}</span>;
  return (
    <button
      type="button"
      {...common}
      className={CHIP_CLASS}
      onClick={() => {
        onEventClick(event, date);
        onAfterClick?.();
      }}
    >
      {body}
    </button>
  );
}

interface DayEventListProps {
  items: readonly ScheduleDayEvent[];
  slots: ScheduleEventSlots;
  onAfterClick?(): void;
  /** 没有事项时的提示(周议程、手机日列表);不给则什么都不渲染。 */
  empty?: string;
}

/** 一天的完整事项列表(带时刻):周议程每行、「+k」浮层、手机月视图选中日下方共用。 */
export function DayEventList({ items, slots, onAfterClick, empty }: DayEventListProps) {
  if (items.length === 0 && empty) {
    return <span className="text-caption text-ink-faint" data-part="schedule-empty">{empty}</span>;
  }
  return (
    <>
      {items.map((item) => (
        <EventChip key={`${item.event.id}-${item.date}`} item={item} slots={slots} withTime onAfterClick={onAfterClick} />
      ))}
    </>
  );
}

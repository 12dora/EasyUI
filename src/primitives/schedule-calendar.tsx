"use client";

import type { UiLocale } from "../label-locale";
import { useMemo, useState, type ReactNode } from "react";

import type { MotionProp } from "../motion-policy";
import { useDefaultLabels } from "../use-default-labels";
import { CalendarBody, type DateCalendarLabels, type DateCalendarRange, type DateCalendarView } from "./date-calendar";
import { CalendarHeader } from "./date-calendar-header";
import { useCalendarModel, type CalendarModel } from "./date-calendar-model";
import { WeekAgenda } from "./date-calendar-week";
import { bucketEvents, type ScheduleDayEvent, type ScheduleEvent } from "./schedule-calendar-events";
import { SCHEDULE_CALENDAR_LABEL_CATALOG } from "./schedule-calendar-labels";
import { ScheduleMonthGrid } from "./schedule-calendar-month";
import { DayEventList, type ScheduleEventRenderContext, type ScheduleEventSlots } from "./schedule-calendar-parts";
import { useCompactLayoutState } from "./use-compact-layout";

export type { ScheduleEvent } from "./schedule-calendar-events";
export type { ScheduleEventRenderContext } from "./schedule-calendar-parts";

export interface ScheduleCalendarLabels extends DateCalendarLabels {
  /** 月格子放不下时的入口,如 (3) → 「还有 3 项」。 */
  more(count: number): string;
  /** 「还有 k 项」浮层与手机日列表的标题,如 ("2026-10-17") → 「10月17日」。 */
  dayTitle(date: string): string;
  /** 某天没有事项(周议程每行、手机日列表)。 */
  empty: string;
}

export interface ScheduleCalendarProps {
  /** 事项;跨天事项(给了 `end`)在经过的每一天各显示一枚。 */
  events: readonly ScheduleEvent[];
  /** 本地今天;水合前为 null(不高亮今天、「今天」按钮不可用)。 */
  today: string | null;
  /** 选中日期(受控);不给时内部维护,初值 `defaultValue` → `today`。 */
  value?: string;
  defaultValue?: string;
  onChange?(date: string): void;
  /** 视图(受控);不给时内部维护,初值 `defaultView` → 紧凑布局(手机 / 窄内容区)为周议程,否则为月视图。 */
  view?: DateCalendarView;
  defaultView?: DateCalendarView;
  onViewChange?(view: DateCalendarView): void;
  /** 点事项;跨天事项带上被点的那一天。 */
  onEventClick?(event: ScheduleEvent, date: string): void;
  /**
   * 挂载时与显示范围变化时回调(月视图含前后补位的日子),宿主按范围取事项。
   * 非受控且没给 `defaultView` 时,等紧凑布局判定出来(水合后)才报第一次,不会先报月再报周。
   */
  onRangeChange?(range: DateCalendarRange): void;
  /** 自定义事项内容(替换默认的色调标签;点击与测试钩子仍由组件负责)。 */
  renderEvent?(event: ScheduleEvent, context: ScheduleEventRenderContext): ReactNode;
  /** 月格子最多几行(含「还有 k 项」),默认 3。 */
  maxEventsPerDay?: number;
  maxDate?: string;
  minDate?: string;
  isDisabled?(date: string): boolean;
  /** 带 `Z` / 偏移的事项时刻按此时区归日与显示,默认 `APP_TIME_ZONE`;纯日期与无偏移的墙上时间按字面。 */
  timeZone?: string;
  /** 缺省取 `SCHEDULE_CALENDAR_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<ScheduleCalendarLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /** 选中底色滑动与「还有 k 项」浮层的进出场:缺省跟随最近的 `<MotionPolicy>`;`"none"` 关闭。 */
  motion?: MotionProp;
  className?: string;
  testId?: string;
}

const EMPTY: readonly ScheduleDayEvent[] = [];

function useOwnState<T>(controlled: T | undefined, initial: T | undefined, onChange?: (next: T) => void): [T | undefined, (next: T) => void] {
  const [own, setOwn] = useState<T | undefined>(initial);
  const set = (next: T) => {
    if (controlled === undefined) setOwn(next);
    onChange?.(next);
  };
  return [controlled ?? own, set];
}

interface BodyProps {
  props: ScheduleCalendarProps;
  view: DateCalendarView;
  compact: boolean;
  model: CalendarModel;
  labels: ScheduleCalendarLabels;
  selected: string;
}

/** 选中日的事项列表(手机月视图放在网格下方)。 */
function SelectedDayList({ date, items, labels, slots }: { date: string; items: readonly ScheduleDayEvent[]; labels: ScheduleCalendarLabels; slots: ScheduleEventSlots }) {
  return (
    <section aria-label={labels.dayTitle(date)} className="flex flex-col gap-1 border-t border-ink/10 pt-2" data-test-id={slots.testId ? `${slots.testId}-day-list` : undefined}>
      <span className="text-caption font-medium text-ink-soft">{labels.dayTitle(date)}</span>
      <DayEventList items={items} slots={slots} empty={labels.empty} />
    </section>
  );
}

function ScheduleBody({ props, view, compact, model, labels, selected }: BodyProps) {
  const { page, days, title, context } = model;
  const rangeStart = page.cells[0].date;
  const rangeEnd = page.cells[page.cells.length - 1].date;
  const { events, timeZone } = props;
  const buckets = useMemo(() => bucketEvents(events, rangeStart, rangeEnd, timeZone), [events, rangeStart, rangeEnd, timeZone]);
  const slots: ScheduleEventSlots = { view, testId: props.testId, onEventClick: props.onEventClick, renderEvent: props.renderEvent };
  const itemsOf = (date: string) => buckets.get(date) ?? EMPTY;
  if (view === "week") {
    return <WeekAgenda days={days} label={title} context={context} interactiveDetail renderDayDetail={(date) => <DayEventList items={itemsOf(date)} slots={slots} empty={labels.empty} />} />;
  }
  if (compact) {
    // 手机 / 窄内容区:月格子太窄放不下标题,改为日期 + 圆点,选中日的事项列在网格下方。
    const marked = days.map((day) => ({ ...day, marker: itemsOf(day.date).length > 0 ? <span className="block size-1 rounded-full bg-current opacity-60" /> : null }));
    return (
      <>
        <CalendarBody view="month" fill={false} days={marked} title={title} labels={labels} context={context} />
        <SelectedDayList date={selected} items={itemsOf(selected)} labels={labels} slots={slots} />
      </>
    );
  }
  return <ScheduleMonthGrid days={days} buckets={buckets} maxEvents={props.maxEventsPerDay ?? 3} title={title} labels={labels} context={context} slots={slots} motion={props.motion} />;
}

interface ShellProps {
  props: ScheduleCalendarProps;
  value: string;
  onChange(date: string): void;
  view: DateCalendarView;
  onViewChange(view: DateCalendarView): void;
  compact: boolean;
  rangeReady: boolean;
  labels: ScheduleCalendarLabels;
}

function ScheduleShell({ props, value, onChange, view, onViewChange, compact, rangeReady, labels }: ShellProps) {
  const model = useCalendarModel({ ...props, value, onChange, view, labels, rangeReady });
  return (
    <div className={`flex flex-col gap-2 ${props.className ?? ""}`} data-test-id={props.testId} data-view={view} data-compact={String(compact)}>
      <CalendarHeader state={model.header} view={view} labels={labels} onViewChange={onViewChange} />
      <ScheduleBody props={props} view={view} compact={compact} model={model} labels={labels} selected={value} />
    </div>
  );
}

/**
 * 日程日历:DateCalendar 的周 / 月骨架 + 事项。月视图每格最多 `maxEventsPerDay` 行,放不下时「还有 k 项」打开浮层;
 * 周视图为 7 行议程,每天列出全部事项(带时刻);紧凑布局下缺省周议程,月视图改为圆点 + 选中日列表。
 * 选中日期与今天都还不知道(水合前且未给 value / defaultValue)时不渲染。
 */
export function ScheduleCalendar(props: ScheduleCalendarProps) {
  const labels = useDefaultLabels(SCHEDULE_CALENDAR_LABEL_CATALOG, props.labels, props.locale);
  const compactState = useCompactLayoutState();
  const compact = compactState ?? false;
  const [value, setValue] = useOwnState(props.value, props.defaultValue, props.onChange);
  const [view, setView] = useOwnState(props.view, props.defaultView, props.onViewChange);
  // 视图要靠紧凑布局推断、而布局还没判定(水合帧)时,先不报范围。
  const rangeReady = view !== undefined || compactState !== null;
  const selected = value ?? props.today;
  if (selected === null || selected === undefined) return null;
  return (
    <ScheduleShell
      props={props}
      value={selected}
      onChange={setValue}
      view={view ?? (compact ? "week" : "month")}
      onViewChange={setView}
      compact={compact}
      rangeReady={rangeReady}
      labels={labels}
    />
  );
}

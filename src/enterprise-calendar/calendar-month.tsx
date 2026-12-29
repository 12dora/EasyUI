"use client";

import { memo, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { nextDay } from "./calendar-dates";
import type { CalendarBand, CalendarCell, MonthWeeks } from "./calendar-model";
import type { CalendarCellTone, EnterpriseCalendarLabels } from "./types";

/** 四种样子都取主题色(暗色跟着变):只有例外的日子上底色,上班只写数字、每周休息日写淡。 */
export const CALENDAR_TONE_CLASS: Readonly<Record<CalendarCellTone, string>> = {
  work: "text-ink",
  rest: "text-ink-faint",
  holiday: "bg-evergreen-soft text-evergreen-ink",
  extra: "bg-status-pending-soft text-status-pending-ink",
};

const BAND_CLASS: Readonly<Record<CalendarBand, string>> = {
  single: "rounded-[var(--radius-control)]",
  start: "rounded-l-[var(--radius-control)]",
  middle: "",
  end: "rounded-r-[var(--radius-control)]",
};

const CELL_CLASS = "relative flex h-11 w-full flex-col items-center pt-0.5";

/** 打开浮层的那天整格描一圈动作色。 */
function cellClass(cell: CalendarCell, selected: boolean): string {
  const shape = BAND_CLASS[cell.band ?? "single"];
  return `${CELL_CLASS} ${shape} ${CALENDAR_TONE_CLASS[cell.tone]}${selected ? " ring-2 ring-inset ring-action" : ""}`;
}

/** 节日名:连放的从第一格向右铺在这一段底色里;单日的居中,可略宽出格子。 */
function HolidayName({ name }: { name: NonNullable<CalendarCell["holidayName"]> }) {
  const wide = name.span > 1;
  return (
    <span
      className={`pointer-events-none absolute bottom-0.5 z-10 truncate text-micro ${wide ? "left-0 px-1 text-left" : "left-1/2 max-w-[calc(100%+0.75rem)] -translate-x-1/2"}`}
      style={wide ? { width: `${name.span * 100}%` } : undefined}
      data-part="calendar-holiday-name"
    >
      {name.text}
    </span>
  );
}

/** 格内:居中的几号(今天是实心圆),例外的日子右上角一个角标;读屏名由整格给,这里的文字对读屏隐藏。 */
function DayFace({ cell, marks }: { cell: CalendarCell; marks: EnterpriseCalendarLabels["marks"] }) {
  const mark = cell.tone === "holiday" || cell.tone === "extra" ? marks[cell.tone] : null;
  const noted = cell.manual || cell.national !== null;
  return (
    <span className="contents" aria-hidden="true">
      <span className={`grid size-6 place-items-center rounded-full text-body tabular-nums${cell.today ? " bg-ink font-semibold text-paper" : ""}`} data-part="calendar-day-number">
        {cell.dayOfMonth}
      </span>
      {mark ? (
        <span className="absolute right-1 top-0.5 origin-top-right scale-75 text-micro" data-part="calendar-day-mark">
          {mark}
        </span>
      ) : null}
      {noted ? <span className="absolute left-1 top-1 size-1 rounded-full bg-ink-faint" data-part="calendar-day-note" /> : null}
      {cell.holidayName ? <HolidayName name={cell.holidayName} /> : null}
    </span>
  );
}

/** 各格共有的属性:日期、样子、来源、今天、国家安排(测试与样式钩子)。 */
function dayAttributes(cell: CalendarCell, separator: string, testId: string | undefined) {
  return {
    title: cell.title,
    "aria-label": cell.title.split("\n").join(separator),
    "data-part": "calendar-day",
    "data-date": cell.date,
    "data-tone": cell.tone,
    "data-source": cell.source ?? undefined,
    "data-manual": cell.manual ? "true" : undefined,
    "data-today": cell.today ? "true" : undefined,
    "data-national": cell.national ?? undefined,
    "data-test-id": testId ? `${testId}-day-${cell.date}` : undefined,
  };
}

interface DayProps {
  cell: CalendarCell;
  labels: EnterpriseCalendarLabels;
  testId?: string;
}

/** 只读的一天:不是按钮、不进 Tab 顺序;名字(日期、状态、来源、国家安排)给读屏,悬停看同一段。 */
const StaticDay = memo(function StaticDay({ cell, labels, testId }: DayProps) {
  return (
    <div role="img" {...dayAttributes(cell, labels.separator, testId)} className={cellClass(cell, false)}>
      <DayFace cell={cell} marks={labels.marks} />
    </div>
  );
});

interface ButtonProps extends DayProps {
  selected: boolean;
  /** 打开浮层的宿主(`aria-haspopup`);只响应点击的宿主不声明。 */
  popup: boolean;
  /** 这一格是月内的 Tab 停靠点(其余格 `tabIndex=-1`,用方向键移动)。 */
  stop: boolean;
  onPick: (cell: CalendarCell, anchor: HTMLElement) => void;
}

/** 可点的一天:整格是按钮;读屏名带日期与状态,悬停看节日名、来源与国家安排。 */
const DayButton = memo(function DayButton({ cell, labels, testId, selected, popup, stop, onPick }: ButtonProps) {
  const click = (event: MouseEvent<HTMLButtonElement>) => onPick(cell, event.currentTarget);
  return (
    <button
      type="button"
      {...dayAttributes(cell, labels.separator, testId)}
      aria-haspopup={popup ? "dialog" : undefined}
      aria-expanded={popup ? selected : undefined}
      tabIndex={stop ? 0 : -1}
      onClick={click}
      className={`${cellClass(cell, selected)}${selected ? "" : " hover:ring-1 hover:ring-inset hover:ring-hairline-strong"}`}
    >
      <DayFace cell={cell} marks={labels.marks} />
    </button>
  );
});

interface MonthProps {
  month: number;
  weeks: MonthWeeks;
  labels: EnterpriseCalendarLabels;
  /** 格子是否可点;只读时不渲染按钮、没有方向键导航。 */
  interactive: boolean;
  popup: boolean;
  /** 当前打开浮层的那天,只传落在本月的(别的月份不跟着重画)。 */
  selected: string | null;
  /** 从放假安排跳过来的月份,短暂描边。 */
  marked: boolean;
  onPick: (cell: CalendarCell, anchor: HTMLElement) => void;
  testId?: string;
}

const MONTH_CLASS = "flex min-w-0 scroll-mt-16 scroll-mb-4 flex-col gap-1 rounded-[var(--radius-surface)] border bg-paper p-3";

/** 固定六个周行:各月卡片同高,同一行的日期落在同一条线上;`isolate` 让节日名的层级只在格内有效。 */
const DAYS_CLASS = "isolate grid grid-cols-7 grid-rows-[repeat(6,2.75rem)] gap-y-0.5";

/**
 * 一个月的网格(周一起):月名、星期头与逐日格子。可点时月内只有一个 Tab 停靠点(打开的那天,没有则最近走到的那天,缺省月初),
 * 方向键在月内移动(左右一天、上下一周,Home / End 月初 / 月末),Enter / 空格打开浮层。整月按 `memo` 隔离:点一天只重画涉及的月份。
 */
export const CalendarMonth = memo(function CalendarMonth({ month, weeks, labels, interactive, popup, selected, marked, onPick, testId }: MonthProps) {
  const cells = weeks.flat().filter((cell): cell is CalendarCell => cell !== null);
  const [roved, setRoved] = useState<string | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const dates = cells.map((cell) => cell.date);
  const stopDate = [selected, roved].find((date) => date && dates.includes(date)) ?? dates[0] ?? null;
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const from = (event.target as HTMLElement).closest<HTMLElement>("[data-date]")?.dataset.date;
    const to = from ? nextDay(dates, from, event.key) : null;
    if (!to) return;
    event.preventDefault();
    setRoved(to);
    grid.current?.querySelector<HTMLElement>(`[data-date="${to}"]`)?.focus();
  };
  const title = labels.monthTitle(month);
  return (
    <section
      className={`${MONTH_CLASS} ${marked ? "border-action ring-1 ring-action" : "border-hairline"}`}
      aria-label={title}
      data-part="calendar-month"
      data-month={month}
      data-marked={marked ? "true" : undefined}
      data-test-id={testId ? `${testId}-month-${month}` : undefined}
    >
      <h3 className="px-1 text-body font-semibold text-ink">{title}</h3>
      <div className="grid grid-cols-7 text-center text-micro text-ink-faint" aria-hidden="true">
        {labels.weekdays.map((weekday, index) => (
          <span key={index} className="py-1">
            {weekday}
          </span>
        ))}
      </div>
      <div ref={grid} className={DAYS_CLASS} data-part="calendar-days" onKeyDown={interactive ? onKeyDown : undefined}>
        {weeks.flat().map((cell, index) => {
          if (!cell) return <span key={`pad-${index}`} />;
          if (!interactive) return <StaticDay key={cell.date} cell={cell} labels={labels} testId={testId} />;
          return (
            <DayButton
              key={cell.date}
              cell={cell}
              labels={labels}
              testId={testId}
              selected={selected === cell.date}
              popup={popup}
              stop={cell.date === stopDate}
              onPick={onPick}
            />
          );
        })}
      </div>
    </section>
  );
});

"use client";

import { dateParts } from "./calendar-dates";
import type { CalendarHoliday } from "./calendar-model";
import type { EnterpriseCalendarLabels } from "./types";

interface Props {
  holidays: readonly CalendarHoliday[];
  labels: EnterpriseCalendarLabels;
  /** 点一段假期:跳到它开始的月份。 */
  onPick: (month: number) => void;
  testId?: string;
}

function rangeText(holiday: CalendarHoliday, labels: EnterpriseCalendarLabels): string {
  const from = dateParts(holiday.from);
  if (holiday.to === holiday.from) return labels.holidayList.date(from.month, from.day);
  const to = dateParts(holiday.to);
  return labels.holidayList.range(from.month, from.day, to.month, to.day);
}

function HolidayRow({ holiday, labels, onPick, testId }: { holiday: CalendarHoliday } & Omit<Props, "holidays">) {
  const text = labels.holidayList;
  const makeups = holiday.makeups.map((date) => text.date(dateParts(date).month, dateParts(date).day)).join(text.dateSeparator);
  return (
    <li className="border-t border-hairline-soft">
      <button
        type="button"
        className="flex h-full w-full flex-col gap-0.5 px-3 py-2 text-left hover:bg-paper-subtle"
        onClick={() => onPick(dateParts(holiday.from).month)}
        data-part="calendar-holiday"
        data-from={holiday.from}
        data-test-id={testId ? `${testId}-${holiday.from}` : undefined}
      >
        <span className="flex w-full items-baseline justify-between gap-2">
          <span className="min-w-0 text-body font-medium text-ink">{holiday.name ?? labels.kinds.holiday}</span>
          <span className="whitespace-nowrap text-caption tabular-nums text-evergreen-ink">{text.days(holiday.days)}</span>
        </span>
        <span className="text-caption tabular-nums text-ink-soft">
          {rangeText(holiday, labels)}
          {holiday.closureDays > 0 ? ` · ${text.closure(holiday.closureDays, holiday.days)}` : null}
        </span>
        {makeups ? <span className="text-caption tabular-nums text-status-pending-ink">{text.makeup(makeups)}</span> : null}
      </button>
    </li>
  );
}

/** 全年的放假安排:一段假期一行(节日名、起止日期、天数、归在它名下的调休上班日)。窄处分列排在年历上方。 */
export function CalendarHolidayList({ holidays, labels, onPick, testId }: Props) {
  const title = labels.holidayList.title;
  return (
    <section className="overflow-hidden rounded-[var(--radius-surface)] border border-hairline bg-paper" aria-label={title} data-part="calendar-holidays" data-test-id={testId}>
      <h3 className="px-3 py-2 text-body font-semibold text-ink">{title}</h3>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] @min-[60rem]/calendar:grid-cols-1">
        {holidays.map((holiday) => (
          <HolidayRow key={holiday.from} holiday={holiday} labels={labels} onPick={onPick} testId={testId} />
        ))}
      </ul>
    </section>
  );
}

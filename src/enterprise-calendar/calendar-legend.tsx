"use client";

import { CALENDAR_TONE_CLASS } from "./calendar-month";
import type { EnterpriseCalendarLabels } from "./types";

/** 图例固定三项:放假、调休上班、休息(普通工作日只有数字,不用说明)。色样与格子同色。 */
function legendItems(labels: EnterpriseCalendarLabels) {
  return [
    { tone: "holiday", sample: labels.marks.holiday, text: labels.kinds.holiday },
    { tone: "extra", sample: labels.marks.extra, text: labels.restWork },
    { tone: "rest", sample: "7", text: labels.kinds.rest },
  ] as const;
}

export function CalendarLegendRow({ labels, testId }: { labels: EnterpriseCalendarLabels; testId?: string }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-ink-soft" aria-label={labels.legend} data-part="calendar-legend" data-test-id={testId}>
      {legendItems(labels).map((item) => (
        <li key={item.tone} data-tone={item.tone} className="flex items-center gap-1.5">
          <span
            className={`grid size-5 place-items-center rounded-[var(--radius-control)] border border-hairline text-micro ${CALENDAR_TONE_CLASS[item.tone]}`}
            aria-hidden="true"
          >
            {item.sample}
          </span>
          {item.text}
        </li>
      ))}
    </ul>
  );
}

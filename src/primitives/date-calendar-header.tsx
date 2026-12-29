"use client";

import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import type { DateCalendarLabels, DateCalendarView } from "./date-calendar";
import { DATE_CALENDAR_LABEL_CATALOG } from "./date-calendar-labels";
import type { CalendarHeaderState } from "./date-calendar-model";
import { ChevronIcon, ICON_BUTTON, TEXT_BUTTON } from "./date-calendar-parts";
import { SegmentedToggle, type SegmentedToggleSize } from "./segmented-toggle";

interface CalendarHeaderProps {
  state: CalendarHeaderState;
  view: DateCalendarView;
  labels: DateCalendarLabels;
  onViewChange(view: DateCalendarView): void;
  /** 画周 / 月切换(缺省 true);false 时由宿主放到筛选行的显示方式位。 */
  viewSwitch?: boolean;
}

export interface CalendarViewSwitchProps {
  view: DateCalendarView;
  onViewChange(view: DateCalendarView): void;
  /** 只用到 `week` / `month`;缺省取 `DATE_CALENDAR_LABEL_CATALOG`,逐键覆盖(可直接传 DateCalendar 的同一份 labels)。 */
  labels?: Partial<DateCalendarLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /** 缺省 sm(与筛选行控件同档)。 */
  size?: SegmentedToggleSize;
  testId?: string;
}

/**
 * 日历的周 / 月切换:DateCalendar 标题行里的就是它。宿主给 DateCalendar `viewSwitch={false}` 后,把它放到
 * 筛选行的显示方式位(`FilterBar trailing`),同一个控件、同一个 `data-view-option="week|month"`。
 */
export function CalendarViewSwitch({ view, onViewChange, labels: labelOverrides, locale, size, testId }: CalendarViewSwitchProps) {
  const labels = useDefaultLabels(DATE_CALENDAR_LABEL_CATALOG, labelOverrides, locale);
  return (
    <SegmentedToggle
      value={view}
      options={[
        { value: "week", label: labels.week },
        { value: "month", label: labels.month },
      ]}
      onChange={(next) => {
        if (next !== view) onViewChange(next);
      }}
      aria-label={`${labels.week} / ${labels.month}`}
      size={size}
      testId={testId}
      dataOptionAttribute="data-view-option"
    />
  );
}

/** 标题 + 上一页 / 下一页 / 今天 + 周 / 月切换(DateCalendar 与 ScheduleCalendar 共用)。 */
export function CalendarHeader({ state, view, labels, onViewChange, viewSwitch = true }: CalendarHeaderProps) {
  const { title, canPrev, canNext, todayEnabled, onShift, onToday, sub } = state;
  return (
    <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
      <span className="mr-auto truncate text-card-title font-semibold tabular-nums text-ink" data-test-id={sub("title")}>
        {title}
      </span>
      <button type="button" className={ICON_BUTTON} aria-label={labels.prev} title={labels.prev} disabled={!canPrev} onClick={() => onShift(-1)} data-test-id={sub("prev")}>
        <ChevronIcon direction="left" />
      </button>
      <button type="button" className={ICON_BUTTON} aria-label={labels.next} title={labels.next} disabled={!canNext} onClick={() => onShift(1)} data-test-id={sub("next")}>
        <ChevronIcon direction="right" />
      </button>
      <button type="button" className={TEXT_BUTTON} disabled={!todayEnabled} onClick={onToday} data-test-id={sub("today")}>
        {labels.today}
      </button>
      {viewSwitch ? (
        <span className="ml-1">
          <CalendarViewSwitch view={view} labels={labels} onViewChange={onViewChange} testId={sub("view")} />
        </span>
      ) : null}
    </div>
  );
}

/** 月视图的星期表头(读屏跳过:每个格子的 aria-label 已是完整日期)。 */
export function WeekdayRow({ weekdays }: { weekdays: DateCalendarLabels["weekdays"] }) {
  return (
    <div className="grid grid-cols-7 gap-1 text-center text-caption text-ink-faint" aria-hidden="true">
      {weekdays.map((day, index) => (
        <span key={`${day}-${index}`}>{day}</span>
      ))}
    </div>
  );
}

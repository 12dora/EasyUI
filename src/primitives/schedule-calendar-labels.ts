/**
 * ScheduleCalendar 的双语默认文案(纯数据, 服务端也可 import):在 DateCalendar 文案之上加事项相关的几条。
 * 按 组件 `locale` → `UiLocaleProvider` → 中文 取值, `labels` 逐键覆盖。
 */
import { EN_MONTHS_SHORT } from "../calendar-names";
import type { BilingualLabels } from "../label-locale";
import { DATE_CALENDAR_LABEL_CATALOG } from "./date-calendar-labels";
import type { ScheduleCalendarLabels } from "./schedule-calendar";

function monthDay(iso: string): { month: number; day: number } {
  return { month: Number(iso.slice(5, 7)), day: Number(iso.slice(8, 10)) };
}

const zhCN = {
  ...DATE_CALENDAR_LABEL_CATALOG["zh-CN"],
  more: (count) => `还有 ${count} 项`,
  empty: "无日程",
  dayTitle: (date) => {
    const { month, day } = monthDay(date);
    return `${month}月${day}日`;
  },
} satisfies ScheduleCalendarLabels;

const en = {
  ...DATE_CALENDAR_LABEL_CATALOG.en,
  more: (count) => `${count} more`,
  empty: "No events",
  dayTitle: (date) => {
    const { month, day } = monthDay(date);
    return `${EN_MONTHS_SHORT[month - 1] ?? month} ${day}`;
  },
} satisfies ScheduleCalendarLabels;

export const SCHEDULE_CALENDAR_LABEL_CATALOG: BilingualLabels<ScheduleCalendarLabels> = { name: "scheduleCalendar", "zh-CN": zhCN, en };

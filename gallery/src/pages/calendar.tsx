import { CompactLayoutProvider, FilterBar, Input } from "@easy-enterprise/ui";
import { CalendarViewSwitch, DateCalendar, type DateCalendarLabels, type DateCalendarView } from "@easy-enterprise/ui/primitives/date-calendar";
import { ScheduleCalendar, type ScheduleEvent } from "@easy-enterprise/ui/primitives/schedule-calendar";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* DateCalendar / ScheduleCalendar 陈列页:周 / 月视图、标记、最大日期、周视图铺满的日程详情、带事项的日程日历。today 固定,截图稳定。 */

const TODAY = "2026-10-17";
const DONE = new Set(["2026-10-12", "2026-10-13", "2026-10-15", "2026-10-16"]);

const LABELS: DateCalendarLabels = {
  week: "周",
  month: "月",
  today: "今天",
  prev: "上一页",
  next: "下一页",
  weekdays: ["一", "二", "三", "四", "五", "六", "日"],
  monthTitle: (year, month) => `${year}年${month}月`,
  weekTitle: (start, end) => `${Number(start.slice(5, 7))}月${Number(start.slice(8))}日 – ${Number(end.slice(8))}日`,
  dayLabel: (date) => `${Number(date.slice(5, 7))}月${Number(date.slice(8))}日`,
};

function Marker({ date }: { date: string }) {
  if (!DONE.has(date)) return null;
  return <span className="block size-1 rounded-full bg-[rgb(var(--evergreen))]" aria-hidden="true" />;
}

function useCalendar(initialView: DateCalendarView) {
  const [value, setValue] = useState(TODAY);
  const [view, setView] = useState<DateCalendarView>(initialView);
  return { value, onChange: setValue, view, onViewChange: setView, today: TODAY, labels: LABELS };
}

function MonthDemo() {
  const props = useCalendar("month");
  return <DateCalendar {...props} renderMarker={(date) => <Marker date={date} />} maxDate={TODAY} testId="calendar-month" />;
}

function WeekDemo() {
  const props = useCalendar("week");
  return <DateCalendar {...props} renderMarker={(date) => <Marker date={date} />} testId="calendar-week" />;
}

/** 列表页配方:标题行不画切换(`viewSwitch={false}`),周 / 月切换放在筛选行的显示方式位,仍由同一份受控 view 驱动。 */
function FilterRowSwitchDemo() {
  const props = useCalendar("month");
  return (
    <div className="flex flex-col gap-3">
      <FilterBar trailing={<CalendarViewSwitch view={props.view} onViewChange={props.onViewChange} labels={LABELS} testId="calendar-filter-view" />} testId="calendar-filter-bar">
        <Input placeholder="负责人" aria-label="负责人" width={160} />
      </FilterBar>
      <DateCalendar {...props} viewSwitch={false} renderMarker={(date) => <Marker date={date} />} testId="calendar-filter-row" />
    </div>
  );
}

function AgendaDemo() {
  const props = useCalendar("week");
  return (
    <div className="h-[28rem]">
      <DateCalendar
        {...props}
        fill
        renderDayDetail={(date) => (DONE.has(date) ? "已填写日志" : date <= TODAY ? "未填写" : null)}
      />
    </div>
  );
}

const EVENTS: ScheduleEvent[] = [
  { id: "offsite", start: "2026-10-13", end: "2026-10-15", title: "季度规划会", tone: "progress" },
  { id: "standup", start: "2026-10-16T09:30", title: "部门例会" },
  { id: "review", start: "2026-10-16T14:00", title: "方案评审", tone: "warning" },
  { id: "release", start: "2026-10-17T20:00", title: "版本发布", tone: "success" },
  { id: "w1", start: "2026-10-21T09:00", title: "周会" },
  { id: "w2", start: "2026-10-21T10:30", title: "面试", tone: "warning" },
  { id: "w3", start: "2026-10-21T14:00", title: "培训" },
  { id: "w4", start: "2026-10-21T16:00", title: "复盘", tone: "danger" },
  { id: "audit", start: "2026-10-26", end: "2026-10-28", title: "年度审计", tone: "danger" },
];

function ScheduleDemo({ testId, defaultView }: { testId: string; defaultView?: DateCalendarView }) {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <ScheduleCalendar
        events={EVENTS}
        today={TODAY}
        defaultView={defaultView}
        onEventClick={(event, date) => setPicked(`${date} · ${event.title}`)}
        testId={testId}
      />
      <span className="text-caption text-ink-faint" data-test-id={`${testId}-picked`}>
        {picked ? `已点:${picked}` : "点事项查看回调"}
      </span>
    </div>
  );
}

export default function CalendarPage() {
  return (
    <div data-gallery-page="calendar" className="flex flex-col gap-8">
      <Demo title="视图" description="可在周 / 月之间切换;绿点表示已填写。">
        <StateGrid columns={2}>
          <Variant label="月视图(最大日期 = 今天)">
            <MonthDemo />
          </Variant>
          <Variant label="周视图">
            <WeekDemo />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="切换放进筛选行" description="viewSwitch={false}:标题行只留翻页与今天,周 / 月切换(CalendarViewSwitch)放在 FilterBar trailing 的显示方式位。">
        <FilterRowSwitchDemo />
      </Demo>
      <Demo title="铺满(fill)" description="周视图每天一行,右侧显示摘要。">
        <AgendaDemo />
      </Demo>
      <Demo title="日程日历(ScheduleCalendar)" description="月视图每格最多 3 行,放不下时「还有 k 项」打开浮层;跨天事项每天一枚;周视图每天列出全部事项。">
        <ScheduleDemo testId="schedule-month" />
      </Demo>
      <Demo title="日程日历 · 周视图与紧凑布局" description="紧凑布局(手机 / 窄内容区)缺省周议程;月视图改为圆点 + 选中日列表。">
        <StateGrid columns={2}>
          <Variant label="周视图">
            <ScheduleDemo testId="schedule-week" defaultView="week" />
          </Variant>
          <Variant label="紧凑布局">
            <CompactLayoutProvider compact>
              <ScheduleDemo testId="schedule-compact" />
            </CompactLayoutProvider>
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}

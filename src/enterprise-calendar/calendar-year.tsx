"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { resolveUiLocale } from "../label-locale";
import { AnchoredPopover } from "../primitives/anchored-popover";
import { useUiLocale } from "../ui-locale";
import { useDefaultLabels } from "../use-default-labels";
import { ENTERPRISE_CALENDAR_LABEL_CATALOG } from "./calendar-labels";
import { CalendarHolidayList } from "./calendar-holiday-list";
import { holidaysOf, monthsOf, type CalendarCell } from "./calendar-model";
import { CalendarMonth } from "./calendar-month";
import { useMonthJump } from "./calendar-month-jump";
import { CALENDAR_MONTHS_CLASS } from "./calendar-month-grid";
import type { CompanyCalendarYearProps, EnterpriseCalendarLabels } from "./types";

const PANEL_CLASS = "flex w-64 flex-col gap-3 rounded-[var(--radius-control)] border border-hairline bg-paper p-3 outline-none";

/** 放假安排:窄时在年历上方,容器够宽时在右侧。 */
const ASIDE_CLASS = "@min-[60rem]/calendar:w-64 @min-[60rem]/calendar:shrink-0";

interface DayPopoverProps extends Pick<CompanyCalendarYearProps, "testId"> {
  /** 打开着的那天;`null` = 收起。 */
  cell: CalendarCell | null;
  anchor: RefObject<HTMLElement | null>;
  onDismiss: () => void;
  render: NonNullable<CompanyCalendarYearProps["renderDayPopover"]>;
  labels: EnterpriseCalendarLabels;
}

/** 锚在点开那一格上的浮层,内容由宿主给;按日期重挂,换一天不带着上一天的输入。 */
function DayPopover({ cell, anchor, onDismiss, render, labels, testId }: DayPopoverProps) {
  return (
    <AnchoredPopover
      open={cell !== null}
      anchorRef={anchor}
      placement="bottom-start"
      onDismiss={onDismiss}
      role="dialog"
      aria-label={cell ? cell.dateLabel : labels.editor.close}
      className={PANEL_CLASS}
      testId={testId ? `${testId}-popover` : undefined}
    >
      {cell ? (
        <div key={cell.date} data-part="calendar-popover-body">
          {render(cell.day, onDismiss)}
        </div>
      ) : null}
    </AnchoredPopover>
  );
}

/**
 * 一年 12 个月的格子(周一起)与「放假安排」。`days` 可稀疏,缺的日期按 `restWeekdays` 推出;只有例外的日子上色
 * (放假连成一条并写节日名、休息日上班单独标出),今天是实心圆;悬停看节日名、来源与国家当天的安排
 * (国家与公司不同、手工指定的日子另有一个小点)。点放假安排里的一行,跳到那个月。
 *
 * 交互由宿主决定:不传 `onDayClick` 与 `renderDayPopover` 就是只读(格子不是按钮、不进 Tab 顺序);
 * 传 `renderDayPopover` 时点一天弹出锚在那一格上的浮层(点外面 / Esc 收起),内容由宿主给(如 `CompanyCalendarDayEditor`)。
 */
export function CompanyCalendarYear({
  year,
  days,
  restWeekdays,
  national,
  today,
  onDayClick,
  renderDayPopover,
  labels: labelsProp,
  locale: localeProp,
  testId,
}: CompanyCalendarYearProps) {
  const locale = resolveUiLocale(localeProp, useUiLocale());
  const labels = useDefaultLabels(ENTERPRISE_CALENDAR_LABEL_CATALOG, labelsProp, locale);
  const months = useMemo(() => monthsOf({ year, days, restWeekdays, national, today, labels }), [year, days, restWeekdays, national, today, labels]);
  const [picked, setPicked] = useState<string | null>(null);
  // 锚点每次点选都换一个新的 ref 对象:`AnchoredPopover` 的定位只认 ref 身份,键盘在已打开时 Enter 另一天(open 不变)也要重新定位;
  // 关闭时不动它,焦点仍还给最后点的那一格。
  const [anchor, setAnchor] = useState<RefObject<HTMLElement | null>>({ current: null });
  // 宿主多半传内联回调:用 ref 取最新的,让 `pick` 身份稳定、各月的 memo 不失效。
  const latest = useRef({ onDayClick, popup: renderDayPopover !== undefined });
  useEffect(() => {
    latest.current = { onDayClick, popup: renderDayPopover !== undefined };
  });
  const pick = useCallback((cell: CalendarCell, element: HTMLElement) => {
    latest.current.onDayClick?.(cell.day);
    if (!latest.current.popup) return;
    setAnchor({ current: element });
    setPicked(cell.date);
  }, []);
  const close = useCallback(() => setPicked(null), []);
  // 换年即收起浮层(那天已不在这一年里,切回来也不该自己弹出)。
  useEffect(() => setPicked(null), [year]);
  const interactive = onDayClick !== undefined || renderDayPopover !== undefined;
  const openCell = picked ? (months.flat(2).find((cell) => cell?.date === picked) ?? null) : null;
  const openMonth = openCell ? Number(openCell.date.slice(5, 7)) : 0;
  const holidays = useMemo(() => holidaysOf(months), [months]);
  const root = useRef<HTMLDivElement>(null);
  const { marked, jump } = useMonthJump(root);
  return (
    <>
      {/* 浮层放在容器查询元素之外:它按视口定位。 */}
      <div ref={root} className="@container/calendar">
        <div className="flex flex-col gap-3 @min-[60rem]/calendar:flex-row-reverse @min-[60rem]/calendar:items-start">
          {holidays.length > 0 ? (
            <div className={ASIDE_CLASS}>
              <CalendarHolidayList holidays={holidays} labels={labels} onPick={jump} testId={testId ? `${testId}-holidays` : undefined} />
            </div>
          ) : null}
          <div className="@container/calendar-months min-w-0 @min-[60rem]/calendar:flex-1">
            <div className={CALENDAR_MONTHS_CLASS} data-part="calendar-year" data-year={year} data-test-id={testId}>
              {months.map((weeks, index) => (
                <CalendarMonth
                  key={index}
                  month={index + 1}
                  weeks={weeks}
                  labels={labels}
                  interactive={interactive}
                  popup={renderDayPopover !== undefined}
                  selected={openCell && openMonth === index + 1 ? openCell.date : null}
                  marked={marked === index + 1}
                  onPick={pick}
                  testId={testId}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
      {renderDayPopover ? <DayPopover cell={openCell} anchor={anchor} onDismiss={close} render={renderDayPopover} labels={labels} testId={testId} /> : null}
    </>
  );
}

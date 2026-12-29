// @vitest-environment happy-dom
/**
 * 用户风险:稀疏数据补不全、休息日上班画成普通上班、手工指定与国家不一致的日子看不出来、
 * 只读宿主的格子仍是按钮(误点、读屏念成可操作)、可编辑宿主点了没有浮层。
 */
import { act } from "react";
import { describe, expect, it, vi } from "vitest";

import { click, settle } from "../enterprise/behavior-test-utils";
import { MONTH_MARK_MS } from "./calendar-month-jump";
import { CompanyCalendarYear } from "./calendar-year";
import { DAYS, NATIONAL, REST, TODAY, dayCellOf, installCalendarHooks, mountCalendar, must, q, qa } from "./enterprise-calendar.test-support";
import type { CompanyCalendarYearProps } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

installCalendarHooks();

const grid = (over: Partial<CompanyCalendarYearProps> = {}) => <CompanyCalendarYear year={2026} days={DAYS} restWeekdays={REST} national={NATIONAL} today={TODAY} locale="zh-CN" testId="cal" {...over} />;
const part = (cell: HTMLElement, name: string) => cell.querySelector(`[data-part='calendar-${name}']`);
const markOf = (cell: HTMLElement) => part(cell, "day-mark")?.textContent ?? null;

describe("CompanyCalendarYear:格子", () => {
  it("十二个月都在,稀疏的日期由每周休息日补全;普通工作日与休息日只有数字", async () => {
    await mountCalendar(grid());
    expect(qa("[data-part='calendar-month']")).toHaveLength(12);
    expect(qa("[data-part='calendar-day']")).toHaveLength(365);
    const sunday = dayCellOf("2026-10-11");
    expect(sunday.getAttribute("data-tone")).toBe("rest");
    expect(sunday.hasAttribute("data-source")).toBe(false);
    expect(sunday.textContent).toBe("11");
    expect(dayCellOf("2026-10-06").getAttribute("data-tone")).toBe("work");
    expect(dayCellOf("2026-10-06").textContent).toBe("6");
  });

  it("给了的日子压过推出的:放假写角标与节日名,来源只在提示里;不在本年的日子忽略", async () => {
    await mountCalendar(grid());
    const holiday = dayCellOf("2026-10-01");
    expect(holiday.getAttribute("data-tone")).toBe("holiday");
    expect(markOf(holiday)).toBe("休");
    expect(part(holiday, "holiday-name")?.textContent).toBe("国庆节");
    expect(holiday.textContent).not.toContain("法定");
    expect(holiday.getAttribute("title")).toContain("来源：法定");
    expect(q("[data-part='calendar-day'][data-date='2025-12-31']")).toBeNull();
  });

  it("休息日上班(周日)标「班」,名字里写调休上班", async () => {
    await mountCalendar(grid());
    const swap = dayCellOf("2026-10-04");
    expect(swap.getAttribute("data-tone")).toBe("extra");
    expect(markOf(swap)).toBe("班");
    expect(swap.getAttribute("aria-label")).toContain("调休上班");
  });

  it("手工指定的有小点,悬停提示是同一段文字", async () => {
    await mountCalendar(grid());
    const manual = dayCellOf("2026-06-12");
    expect(manual.getAttribute("data-manual")).toBe("true");
    expect(part(manual, "day-note")).not.toBeNull();
    expect(manual.getAttribute("title")).toBe("6 月 12 日 星期五\n公司旅游\n放假\n来源：手工");
    expect(manual.getAttribute("aria-label")).toBe("6 月 12 日 星期五，公司旅游，放假，来源：手工");
    expect(dayCellOf("2026-10-01").hasAttribute("data-manual")).toBe(false);
    expect(part(dayCellOf("2026-10-01"), "day-note")).toBeNull();
  });

  it("国家与公司不同的日子带提示;一致的不提示", async () => {
    await mountCalendar(grid());
    const works = dayCellOf("2026-10-02");
    expect(works.getAttribute("data-national")).toBe("off");
    expect(works.getAttribute("aria-label")).toContain("国家：放假");
    const rests = dayCellOf("2026-10-11");
    expect(rests.getAttribute("data-national")).toBe("work");
    expect(rests.getAttribute("title")).toContain("国家：调休上班");
    expect(dayCellOf("2026-10-01").hasAttribute("data-national")).toBe(false);
  });

  it("今天是实心圆,提示里写明今天;不给 today 就没有", async () => {
    const view = await mountCalendar(grid());
    const today = dayCellOf(TODAY);
    expect(today.getAttribute("data-today")).toBe("true");
    expect(part(today, "day-number")?.className).toContain("bg-ink");
    expect(today.getAttribute("title")).toContain("今天");
    expect(qa("[data-today='true']")).toHaveLength(1);
    await view.rerender(grid({ today: undefined }));
    expect(qa("[data-today='true']")).toHaveLength(0);
  });

  it("未知来源照常渲染,提示里不写来源", async () => {
    await mountCalendar(grid());
    const unknown = dayCellOf("2026-09-01");
    expect(unknown.getAttribute("data-source")).toBe("mystery");
    expect(unknown.getAttribute("title")).not.toContain("来源");
  });

  it("闰年二月有 29 号;英文界面星期写全称", async () => {
    await mountCalendar(grid({ year: 2028, days: [], national: [], locale: "en" }));
    expect(qa("[data-part='calendar-day']")).toHaveLength(366);
    expect(dayCellOf("2028-02-29").getAttribute("aria-label")).toBe("Tuesday, Feb 29, Work");
    expect(q("[data-part='calendar-month'][data-month='10'] h3")?.textContent).toBe("Oct");
  });

  it("labels 逐键覆盖默认文案", async () => {
    await mountCalendar(grid({ labels: { kinds: { workday: "出勤", rest: "休", holiday: "假" } } }));
    expect(dayCellOf("2026-10-06").getAttribute("aria-label")).toContain("出勤");
  });
});

describe("CompanyCalendarYear:放假安排", () => {
  const rows = () => qa("[data-part='calendar-holiday']");

  it("一段假期一行:节日名、天数、起止日期与归在名下的调休上班", async () => {
    await mountCalendar(
      grid({
        days: [
          { date: "2026-08-21", kind: "holiday", source: "statutory", name: "示例节" },
          { date: "2026-08-22", kind: "holiday", source: "spring_closure", name: "示例节" },
          { date: "2026-08-23", kind: "workday", source: "swap", name: "示例节" },
        ],
        national: [],
      }),
    );
    expect(rows()).toHaveLength(1);
    expect(rows()[0]?.textContent).toBe("示例节2 天8 月 21 日 – 22 日 · 含厂休 1 天8 月 23 日 调休上班");
  });

  it("点一行:跳到那个月并短暂描边", async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    await mountCalendar(grid());
    const month = must(q("[data-part='calendar-month'][data-month='10']"), "october");
    await click(must(q("[data-part='calendar-holiday'][data-from='2026-10-01']"), "holiday row"));
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(scroll.mock.contexts[0]).toBe(month);
    expect(month.getAttribute("data-marked")).toBe("true");
    expect(qa("[data-marked='true']")).toHaveLength(1);
    vi.useFakeTimers();
    await click(must(q("[data-part='calendar-holiday'][data-from='2026-06-12']"), "holiday row"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(MONTH_MARK_MS);
    });
    expect(qa("[data-marked='true']")).toHaveLength(0);
    vi.useRealTimers();
  });

  it("没有放假的一年不放空清单", async () => {
    await mountCalendar(grid({ days: [], national: [] }));
    expect(q("[data-part='calendar-holidays']")).toBeNull();
  });
});

describe("CompanyCalendarYear:只读与可点", () => {
  it("只读(不传 onDayClick 与 renderDayPopover):没有按钮、没有弹出声明,格子是带名字的图像", async () => {
    await mountCalendar(grid());
    expect(qa("[data-part='calendar-year'] button")).toHaveLength(0);
    expect(qa("[aria-haspopup]")).toHaveLength(0);
    const cell = dayCellOf("2026-10-01");
    expect(cell.getAttribute("role")).toBe("img");
    expect(cell.hasAttribute("tabindex")).toBe(false);
    await click(cell);
    expect(q("[role='dialog']")).toBeNull();
  });

  it("只给 onDayClick:格子是按钮,点击带补全后的那一天回调;不弹浮层", async () => {
    const onDayClick = vi.fn();
    await mountCalendar(grid({ onDayClick }));
    expect(qa("[data-part='calendar-day']").every((cell) => cell.tagName === "BUTTON")).toBe(true);
    await click(dayCellOf("2026-10-11"));
    expect(onDayClick).toHaveBeenCalledWith({ date: "2026-10-11", kind: "rest", source: "weekly" });
    await click(dayCellOf("2026-10-01"));
    expect(onDayClick).toHaveBeenLastCalledWith(DAYS[0]);
    expect(q("[role='dialog']")).toBeNull();
  });

  it("可编辑(给 renderDayPopover):点一天弹出以日期命名的浮层,内容由宿主给;close 收起", async () => {
    const renderDayPopover = vi.fn((day: { date: string }, close: () => void) => (
      <button type="button" data-test-id="pop-close" onClick={close}>
        {day.date}
      </button>
    ));
    await mountCalendar(grid({ renderDayPopover }));
    expect(q("[role='dialog']")).toBeNull();
    const button = dayCellOf("2026-10-01");
    expect(button.getAttribute("aria-haspopup")).toBe("dialog");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    await click(button);
    const dialog = q("[role='dialog']");
    expect(dialog?.getAttribute("aria-label")).toBe("10 月 1 日 星期四");
    expect(dialog?.textContent).toBe("2026-10-01");
    expect(dayCellOf("2026-10-01").getAttribute("aria-expanded")).toBe("true");
    expect(dayCellOf("2026-10-01").className).toContain("ring-action");
    await click(q("[data-test-id='pop-close']")!);
    await settle(30);
    expect(q("[role='dialog']")).toBeNull();
    expect(dayCellOf("2026-10-01").getAttribute("aria-expanded")).toBe("false");
  });

  it("再点另一天:浮层换成那一天的内容", async () => {
    await mountCalendar(grid({ renderDayPopover: (day) => <span>{day.date}</span> }));
    await click(dayCellOf("2026-10-01"));
    await click(dayCellOf("2026-10-06"));
    expect(q("[role='dialog']")?.textContent).toBe("2026-10-06");
  });

  const withPopover = () => grid({ renderDayPopover: (day) => <button type="button" data-test-id="pop-inner">{day.date}</button> });
  const press = async (name: string) => {
    await act(async () => {
      (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
    });
  };

  it("Esc 收起浮层,焦点回到点开的那一格", async () => {
    await mountCalendar(withPopover());
    const button = dayCellOf("2026-10-01");
    button.focus();
    await click(button);
    must(q("[data-test-id='pop-inner']"), "popover content").focus();
    await press("Escape");
    await settle(30);
    expect(q("[role='dialog']")).toBeNull();
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  it("点浮层和那一格之外收起;点浮层里面不收起", async () => {
    await mountCalendar(withPopover());
    await click(dayCellOf("2026-10-01"));
    const pointerdown = async (target: Element) => {
      await act(async () => {
        target.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
      });
    };
    await pointerdown(must(q("[data-test-id='pop-inner']"), "popover content"));
    expect(q("[role='dialog']")).not.toBeNull();
    await pointerdown(document.body);
    await settle(30);
    expect(q("[role='dialog']")).toBeNull();
  });

  it("键盘在浮层开着时 Enter 另一天:浮层换内容并重新锚到那一格", async () => {
    await mountCalendar(withPopover());
    const first = dayCellOf("2026-10-01");
    const second = dayCellOf("2026-10-02");
    const rectAt = (left: number) => ({ top: 100, bottom: 130, left, right: left + 30, width: 30, height: 30, x: left, y: 100, toJSON: () => ({}) }) as DOMRect;
    first.getBoundingClientRect = () => rectAt(100);
    second.getBoundingClientRect = () => rectAt(300);
    await click(first);
    expect(q("[role='dialog']")?.style.left).toBe("100px");
    await click(second);
    expect(q("[role='dialog']")?.textContent).toBe("2026-10-02");
    expect(q("[role='dialog']")?.style.left).toBe("300px");
    expect(second.getAttribute("aria-expanded")).toBe("true");
    expect(first.getAttribute("aria-expanded")).toBe("false");
  });

  it("换年收起浮层", async () => {
    const view = await mountCalendar(grid({ renderDayPopover: (day) => <span>{day.date}</span> }));
    await click(dayCellOf("2026-10-01"));
    expect(q("[role='dialog']")).not.toBeNull();
    await view.rerender(grid({ year: 2027, renderDayPopover: (day) => <span>{day.date}</span> }));
    await settle(30);
    expect(q("[role='dialog']")).toBeNull();
  });
});

describe("CompanyCalendarYear:键盘", () => {
  const key = async (element: HTMLElement, name: string) => {
    await act(async () => {
      element.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
    });
  };

  it("每月只有一个 Tab 停靠点(月初);方向键月内移动、Home / End 到月初月末、越出本月不动", async () => {
    await mountCalendar(grid({ onDayClick: vi.fn() }));
    const october = qa("[data-part='calendar-month'][data-month='10'] [data-part='calendar-day']");
    expect(october.filter((cell) => cell.getAttribute("tabindex") === "0").map((cell) => cell.getAttribute("data-date"))).toEqual(["2026-10-01"]);
    await key(dayCellOf("2026-10-01"), "ArrowRight");
    expect(document.activeElement?.getAttribute("data-date")).toBe("2026-10-02");
    await key(dayCellOf("2026-10-02"), "ArrowDown");
    expect(document.activeElement?.getAttribute("data-date")).toBe("2026-10-09");
    await key(dayCellOf("2026-10-09"), "End");
    expect(document.activeElement?.getAttribute("data-date")).toBe("2026-10-31");
    await key(dayCellOf("2026-10-31"), "ArrowRight");
    expect(document.activeElement?.getAttribute("data-date")).toBe("2026-10-31");
    await key(dayCellOf("2026-10-31"), "Home");
    expect(document.activeElement?.getAttribute("data-date")).toBe("2026-10-01");
  });
});

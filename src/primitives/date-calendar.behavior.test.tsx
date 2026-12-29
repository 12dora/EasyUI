// @vitest-environment happy-dom
/**
 * 用户风险:日历翻页时悄悄改掉了选中日期(编辑器跟着跳到别的日子);未来日期还能点;
 * 水合前就把服务端的"今天"高亮出来;外部切换日期后日历还停在旧的一页。
 */
import type { ReactNode } from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("motion/react", () => {
  function strip<T extends Record<string, unknown>>(props: T) {
    const { layoutId: _l, transition, ...rest } = props;
    return { ...rest, "data-pill-transition": JSON.stringify(transition) };
  }
  return {
    motion: {
      span: (props: Record<string, unknown> & { children?: ReactNode }) => <span {...strip(props)} data-pill="motion" />,
    },
  };
});

import { DURATION, EASE_OUT_PAPER } from "../motion";
import { MOTION_SUBTLE_FACTOR } from "../motion-policy";
import { click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { CalendarViewSwitch, DateCalendar, type DateCalendarLabels, type DateCalendarProps } from "./date-calendar";
import { calendarPage } from "./date-calendar-grid";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => {
  installReducedMotion(false);
});

afterEach(async () => {
  await view?.unmount();
  view = null;
});

const labels: DateCalendarLabels = {
  week: "周",
  month: "月",
  today: "今天",
  prev: "上一页",
  next: "下一页",
  weekdays: ["一", "二", "三", "四", "五", "六", "日"],
  monthTitle: (year, month) => `${year}年${month}月`,
  weekTitle: (start, end) => `${start}~${end}`,
  dayLabel: (date) => `day ${date}`,
};

function props(overrides: Partial<DateCalendarProps> = {}): DateCalendarProps {
  return {
    value: "2026-10-14",
    onChange: () => undefined,
    view: "week",
    onViewChange: () => undefined,
    today: "2026-10-16",
    labels,
    testId: "cal",
    ...overrides,
  };
}

function q(id: string): HTMLButtonElement {
  const element = view?.host.querySelector(`[data-test-id='${id}']`);
  if (!(element instanceof HTMLElement)) throw new Error(`Missing ${id}`);
  return element as HTMLButtonElement;
}

function dayIds(): string[] {
  return Array.from(view?.host.querySelectorAll("[data-test-id^='cal-day-']") ?? []).map(
    (node) => node.getAttribute("data-test-id")?.replace("cal-day-", "") ?? "",
  );
}

function title(): string {
  return q("cal-title").textContent ?? "";
}

describe("DateCalendar 渲染", () => {
  it("周视图:周一开头的 7 天,标题用 weekTitle", async () => {
    view = await mount(<DateCalendar {...props()} />);
    expect(dayIds()).toEqual([
      "2026-10-12", "2026-10-13", "2026-10-14", "2026-10-15", "2026-10-16", "2026-10-17", "2026-10-18",
    ]);
    expect(title()).toBe("2026-10-12~2026-10-18");
    expect(q("cal-day-2026-10-14").getAttribute("aria-pressed")).toBe("true");
    expect(q("cal-day-2026-10-14").getAttribute("aria-label")).toBe("day 2026-10-14");
    expect(q("cal-day-2026-10-12").textContent).toContain("一");
  });

  it("月视图:补满整周,相邻月日期标为 in-page=false", async () => {
    view = await mount(<DateCalendar {...props({ view: "month" })} />);
    const ids = dayIds();
    expect(ids.length % 7).toBe(0);
    expect(ids[0]).toBe("2026-09-28");
    expect(ids.at(-1)).toBe("2026-11-01");
    expect(title()).toBe("2026年10月");
    expect(q("cal-day-2026-09-28").getAttribute("data-in-page")).toBe("false");
    expect(q("cal-day-2026-10-01").getAttribute("data-in-page")).toBe("true");
  });

  it("月历网格为 5–6 行", () => {
    expect(calendarPage("month", "2026-02-10").cells.length).toBe(35);
    expect(calendarPage("month", "2026-03-10").cells.length).toBe(42);
  });

  it("renderMarker 渲染在日期下方", async () => {
    view = await mount(<DateCalendar {...props({ renderMarker: (date) => (date === "2026-10-13" ? <i data-mark /> : null) })} />);
    expect(q("cal-day-2026-10-13").querySelector("[data-mark]")).not.toBeNull();
    expect(q("cal-day-2026-10-14").querySelector("[data-mark]")).toBeNull();
  });
});

describe("DateCalendar 交互", () => {
  it("roving tabindex:只有选中日可 Tab;方向键移动焦点、跳过不可用的日子", async () => {
    view = await mount(<DateCalendar {...props({ view: "month", isDisabled: (date) => date === "2026-10-15" })} />);
    const stops = view.host.querySelectorAll("[data-test-id^='cal-day-'][tabindex='0']");
    expect(Array.from(stops).map((node) => node.getAttribute("data-test-id"))).toEqual(["cal-day-2026-10-14"]);
    q("cal-day-2026-10-14").focus();
    await act(async () => {
      q("cal-day-2026-10-14").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(document.activeElement).toBe(q("cal-day-2026-10-16"));
    await act(async () => {
      q("cal-day-2026-10-16").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    });
    expect(document.activeElement).toBe(q("cal-day-2026-10-09"));
  });

  it("翻页只移动显示页,不触发 onChange", async () => {
    const onChange = vi.fn();
    view = await mount(<DateCalendar {...props({ onChange })} />);
    await click(q("cal-prev"));
    expect(dayIds()[0]).toBe("2026-10-05");
    await click(q("cal-next"));
    await click(q("cal-next"));
    expect(dayIds()[0]).toBe("2026-10-19");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("点击日期调用 onChange", async () => {
    const onChange = vi.fn();
    view = await mount(<DateCalendar {...props({ onChange })} />);
    await click(q("cal-day-2026-10-13"));
    expect(onChange).toHaveBeenCalledWith("2026-10-13");
  });

  it("maxDate 之后的日期禁用,且不能翻到整页超出的那一页", async () => {
    const onChange = vi.fn();
    view = await mount(<DateCalendar {...props({ onChange, maxDate: "2026-10-16" })} />);
    const future = q("cal-day-2026-10-17");
    expect(future.disabled).toBe(true);
    await click(future);
    expect(onChange).not.toHaveBeenCalled();
    expect(q("cal-day-2026-10-16").disabled).toBe(false);
    expect(q("cal-next").disabled).toBe(true);
    expect(q("cal-prev").disabled).toBe(false);
  });

  it("minDate 之前禁用,isDisabled 额外禁用", async () => {
    view = await mount(
      <DateCalendar {...props({ minDate: "2026-10-13", isDisabled: (date) => date === "2026-10-15" })} />,
    );
    expect(q("cal-day-2026-10-12").disabled).toBe(true);
    expect(q("cal-day-2026-10-15").disabled).toBe(true);
    expect(q("cal-prev").disabled).toBe(true);
  });

  it("切换周/月调用 onViewChange", async () => {
    const onViewChange = vi.fn();
    view = await mount(<DateCalendar {...props({ onViewChange })} />);
    const monthOption = q("cal-view").querySelector("[data-view-option='month']");
    if (!monthOption) throw new Error("Missing month option");
    await click(monthOption);
    expect(onViewChange).toHaveBeenCalledWith("month");
  });

  it("viewSwitch=false 不画周/月切换,视图仍由外部 view 驱动", async () => {
    const onRangeChange = vi.fn();
    view = await mount(<DateCalendar {...props({ viewSwitch: false, onRangeChange })} />);
    expect(view.host.querySelector("[data-test-id='cal-view']")).toBeNull();
    expect(q("cal-prev")).toBeTruthy();
    expect(q("cal-today")).toBeTruthy();

    await view.rerender(<DateCalendar {...props({ viewSwitch: false, onRangeChange, view: "month" })} />);
    expect(title()).toBe("2026年10月");
    expect(onRangeChange).toHaveBeenLastCalledWith({ start: "2026-09-28", end: "2026-11-01", view: "month" });
  });

  it("CalendarViewSwitch 放在日历外:与标题行同一控件(data-view-option),缺省文案", async () => {
    const onViewChange = vi.fn();
    view = await mount(
      <>
        <CalendarViewSwitch view="week" onViewChange={onViewChange} testId="row-view" />
        <DateCalendar {...props({ viewSwitch: false, onViewChange })} />
      </>,
    );
    const option = (value: string) => {
      const node = q("row-view").querySelector(`[data-view-option='${value}']`);
      if (!node) throw new Error(`Missing ${value} option`);
      return node;
    };
    expect([option("week").textContent, option("month").textContent]).toEqual(["周", "月"]);
    expect(q("row-view").getAttribute("aria-label")).toBe("周 / 月");
    expect(option("week").getAttribute("aria-pressed")).toBe("true");
    await click(option("week"));
    expect(onViewChange).not.toHaveBeenCalled();
    await click(option("month"));
    expect(onViewChange).toHaveBeenCalledWith("month");
    expect(view.host.querySelector("[data-test-id='cal-view']")).toBeNull();
  });

  it("今天按钮回到今天并选中;today 为 null 时禁用", async () => {
    const onChange = vi.fn();
    view = await mount(<DateCalendar {...props({ onChange, value: "2026-09-01" })} />);
    await click(q("cal-today"));
    expect(onChange).toHaveBeenCalledWith("2026-10-16");
    expect(dayIds()).toContain("2026-10-16");

    await view.rerender(<DateCalendar {...props({ onChange, today: null })} />);
    expect(q("cal-today").disabled).toBe(true);
  });
});

describe("DateCalendar 今天与外部同步", () => {
  it("today 有值时标 aria-current=date;null 时不高亮", async () => {
    view = await mount(<DateCalendar {...props()} />);
    expect(q("cal-day-2026-10-16").getAttribute("aria-current")).toBe("date");
    expect(q("cal-day-2026-10-16").className).toContain("ring-1");

    await view.rerender(<DateCalendar {...props({ today: null })} />);
    expect(q("cal-day-2026-10-16").getAttribute("aria-current")).toBeNull();
    expect(q("cal-day-2026-10-16").getAttribute("data-today")).toBe("false");
    expect(q("cal-day-2026-10-16").className).not.toContain("ring-1");
  });

  it("外部改 value 时显示页跟到新日期", async () => {
    view = await mount(<DateCalendar {...props()} />);
    await click(q("cal-prev"));
    await click(q("cal-prev"));
    expect(dayIds()[0]).toBe("2026-09-28");

    await view.rerender(<DateCalendar {...props({ value: "2026-08-05" })} />);
    expect(dayIds()[0]).toBe("2026-08-03");
    expect(q("cal-day-2026-08-05").getAttribute("aria-pressed")).toBe("true");

    await view.rerender(<DateCalendar {...props({ value: "2026-08-05", view: "month" })} />);
    expect(title()).toBe("2026年8月");
  });

  it("reduced motion 下选中底色不用动画组件", async () => {
    installReducedMotion(true);
    view = await mount(<DateCalendar {...props()} />);
    expect(q("cal-day-2026-10-14").querySelector("[data-pill='motion']")).toBeNull();
  });

  it("motion=\"none\" 下同样不用动画底色(与 MotionPolicy 同一解析)", async () => {
    view = await mount(<DateCalendar {...props({ motion: "none" })} />);
    expect(q("cal-day-2026-10-14").querySelector("[data-pill='motion']")).toBeNull();
  });

  it("默认用动画底色", async () => {
    view = await mount(<DateCalendar {...props()} />);
    expect(q("cal-day-2026-10-14").querySelector("[data-pill='motion']")).not.toBeNull();
  });

  it("选中底色用 token 补间(时长 / 曲线取 state 规格,不回弹),subtle 缩短", async () => {
    const transitionOf = () => JSON.parse(q("cal-day-2026-10-14").querySelector("[data-pill='motion']")?.getAttribute("data-pill-transition") ?? "null");
    view = await mount(<DateCalendar {...props()} />);
    expect(transitionOf()).toEqual({ duration: DURATION.fast, ease: [...EASE_OUT_PAPER] });
    await view.unmount();
    view = await mount(<DateCalendar {...props({ motion: "subtle" })} />);
    expect(transitionOf().duration).toBeCloseTo(DURATION.fast * MOTION_SUBTLE_FACTOR, 3);
  });
});

describe("DateCalendar onRangeChange", () => {
  it("挂载时报当前页;月视图包含前后补位日期", async () => {
    const onRangeChange = vi.fn();
    view = await mount(<DateCalendar {...props({ view: "month", onRangeChange })} />);
    expect(onRangeChange).toHaveBeenCalledTimes(1);
    expect(onRangeChange).toHaveBeenLastCalledWith({ start: "2026-09-28", end: "2026-11-01", view: "month" });
  });

  it("翻页、今天、切换视图、外部改 value 时各报一次", async () => {
    const onRangeChange = vi.fn();
    view = await mount(<DateCalendar {...props({ onRangeChange })} />);
    expect(onRangeChange).toHaveBeenLastCalledWith({ start: "2026-10-12", end: "2026-10-18", view: "week" });

    await click(q("cal-prev"));
    expect(onRangeChange).toHaveBeenLastCalledWith({ start: "2026-10-05", end: "2026-10-11", view: "week" });

    await click(q("cal-today"));
    expect(onRangeChange).toHaveBeenLastCalledWith({ start: "2026-10-12", end: "2026-10-18", view: "week" });
    expect(onRangeChange).toHaveBeenCalledTimes(3);

    await view.rerender(<DateCalendar {...props({ onRangeChange, view: "month" })} />);
    expect(onRangeChange).toHaveBeenLastCalledWith({ start: "2026-09-28", end: "2026-11-01", view: "month" });

    await view.rerender(<DateCalendar {...props({ onRangeChange, view: "month", value: "2026-08-05" })} />);
    expect(onRangeChange).toHaveBeenLastCalledWith({ start: "2026-07-27", end: "2026-09-06", view: "month" });
    expect(onRangeChange).toHaveBeenCalledTimes(5);
  });

  it("同一范围不重复报(同页内改 value、换回调引用)", async () => {
    const onRangeChange = vi.fn();
    view = await mount(<DateCalendar {...props({ onRangeChange })} />);
    await view.rerender(<DateCalendar {...props({ onRangeChange, value: "2026-10-13" })} />);
    const next = vi.fn();
    await view.rerender(<DateCalendar {...props({ onRangeChange: next, value: "2026-10-13" })} />);
    expect(onRangeChange).toHaveBeenCalledTimes(1);
    expect(next).not.toHaveBeenCalled();
  });
});

describe("DateCalendar 周议程(fill)", () => {
  it("周视图 + fill 渲染 7 行议程,带宿主摘要与标记", async () => {
    view = await mount(
      <DateCalendar
        {...props({
          fill: true,
          renderDayDetail: (date) => <span data-detail={date}>摘要 {date}</span>,
          renderMarker: (date) => (date === "2026-10-13" ? <i data-mark /> : null),
        })}
      />,
    );
    expect(q("cal-grid").getAttribute("data-layout")).toBe("agenda");
    expect(dayIds()).toHaveLength(7);
    expect(dayIds()[0]).toBe("2026-10-12");
    expect(q("cal-day-2026-10-15").querySelector("[data-detail='2026-10-15']")?.textContent).toContain("摘要");
    expect(q("cal-day-2026-10-13").querySelector("[data-mark]")).not.toBeNull();
    expect(q("cal-day-2026-10-12").textContent).toContain("一");
  });

  it("行间发丝线,日期块与摘要之间有竖线;行无圆角", async () => {
    view = await mount(
      <DateCalendar
        {...props({
          fill: true,
          renderDayDetail: (date) => <span data-detail={date}>摘要 {date}</span>,
        })}
      />,
    );
    const grid = q("cal-grid");
    expect(grid.getAttribute("data-layout")).toBe("agenda");
    expect(grid.className.split(/\s+/)).toEqual(expect.arrayContaining(["divide-y", "divide-hairline"]));
    expect(grid.className.split(/\s+/)).not.toContain("gap-1");
    const rows = view.host.querySelectorAll("[data-part='agenda-row']");
    expect(rows).toHaveLength(7);
    for (const row of rows) {
      expect(row.className.split(/\s+/)).toContain("h-14");
      expect(row.className.split(/\s+/)).not.toContain("rounded-lg");
      const rule = row.querySelector("[data-part='agenda-separator']");
      expect(rule).not.toBeNull();
      expect(rule!.className.split(/\s+/)).toEqual(expect.arrayContaining(["w-px", "bg-hairline", "mx-3"]));
    }
    expect(q("cal-day-2026-10-14").getAttribute("aria-pressed")).toBe("true");
  });

  it("点击议程行选中当天;选中与今天状态照常标出", async () => {
    const onChange = vi.fn();
    view = await mount(<DateCalendar {...props({ fill: true, onChange })} />);
    await click(q("cal-day-2026-10-13"));
    expect(onChange).toHaveBeenCalledWith("2026-10-13");
    expect(q("cal-day-2026-10-14").getAttribute("aria-pressed")).toBe("true");
    expect(q("cal-day-2026-10-16").getAttribute("aria-current")).toBe("date");
  });

  it("议程行同样遵守 maxDate", async () => {
    const onChange = vi.fn();
    view = await mount(<DateCalendar {...props({ fill: true, onChange, maxDate: "2026-10-16" })} />);
    expect(q("cal-day-2026-10-17").disabled).toBe(true);
    await click(q("cal-day-2026-10-17"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("不带 fill 的周视图与带 fill 的月视图仍是网格", async () => {
    view = await mount(<DateCalendar {...props({ renderDayDetail: () => <span data-detail /> })} />);
    expect(q("cal-grid").getAttribute("data-layout")).toBe("grid");
    expect(view.host.querySelector("[data-detail]")).toBeNull();

    await view.rerender(<DateCalendar {...props({ view: "month", fill: true })} />);
    expect(q("cal-grid").getAttribute("data-layout")).toBe("grid");
    const grid = q("cal-grid").className.split(/\s+/);
    expect(grid).not.toContain("flex-1");
    expect(grid).not.toContain("auto-rows-fr");
    expect(grid).toContain("auto-rows-[minmax(2.5rem,3.5rem)]");
  });
});

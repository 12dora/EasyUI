// @vitest-environment happy-dom
/**
 * 用户风险:月格子事项多时把格子撑高、看不到其余事项;跨天事项后几天不显示;点事项拿不到被点的那一天;
 * 「还有 k 项」浮层关不掉;手机上默认月视图挤成一团;事项按钮嵌在日期按钮里(读屏与点击都错乱)。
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

import { byTestId, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ScheduleCalendar, type ScheduleCalendarProps, type ScheduleEvent } from "./schedule-calendar";
import { SCHEDULE_CALENDAR_LABEL_CATALOG } from "./schedule-calendar-labels";
import { CompactLayoutProvider } from "./use-compact-layout";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => {
  installReducedMotion(false);
});

afterEach(async () => {
  await view?.unmount();
  view = null;
});

const EVENTS: ScheduleEvent[] = [
  { id: "trip", start: "2026-10-14", end: "2026-10-16", title: "出差", tone: "progress" },
  { id: "a", start: "2026-10-20T09:00", title: "周会" },
  { id: "b", start: "2026-10-20T10:00", title: "评审", tone: "warning" },
  { id: "c", start: "2026-10-20T11:00", title: "面试" },
  { id: "d", start: "2026-10-20T14:00", title: "培训" },
  { id: "e", start: "2026-10-20T16:00", title: "复盘", tone: "danger" },
];

function props(overrides: Partial<ScheduleCalendarProps> = {}): ScheduleCalendarProps {
  return { events: EVENTS, today: "2026-10-17", defaultView: "month", testId: "sc", ...overrides };
}

const q = (testId: string) => byTestId(document, testId);
const maybe = (testId: string) => document.querySelector(`[data-test-id='${testId}']`);

describe("ScheduleCalendar 月视图", () => {
  it("跨天事项在经过的每一天各一枚,后续日标为延续,色调只在圆点上(不是徽标)", async () => {
    view = await mount(<ScheduleCalendar {...props()} />);
    for (const date of ["2026-10-14", "2026-10-15", "2026-10-16"]) expect(maybe(`sc-event-trip-${date}`)).not.toBeNull();
    expect(maybe("sc-event-trip-2026-10-17")).toBeNull();
    expect(q("sc-event-trip-2026-10-15").getAttribute("data-continues")).toBe("true");
    const chip = q("sc-event-trip-2026-10-14");
    expect(chip.querySelector("[data-part='badge']")).toBeNull();
    expect(chip.querySelector("[data-tone]")?.getAttribute("data-tone")).toBe("progress");
    expect(chip.querySelector("[data-part='schedule-event-dot']")?.className).toContain("bg-[rgb(var(--bond))]");
  });

  it("超过 maxEventsPerDay 时显示前 N-1 枚 + 「还有 k 项」,浮层列出全部并可点事项", async () => {
    const onEventClick = vi.fn();
    view = await mount(<ScheduleCalendar {...props({ onEventClick })} />);
    const cell = q("sc-cell-2026-10-20");
    expect(cell.querySelectorAll("[data-part='schedule-event']")).toHaveLength(2);
    const more = q("sc-more-2026-10-20");
    expect(more.textContent).toBe("还有 3 项");
    await click(more);
    const popover = q("sc-more-popover");
    expect(popover.getAttribute("aria-label")).toBe("10月20日");
    expect(popover.querySelectorAll("[data-part='schedule-event']")).toHaveLength(5);
    expect(more.getAttribute("aria-expanded")).toBe("true");
    await click(popover.querySelector("[data-event-id='e']") as Element);
    expect(onEventClick).toHaveBeenCalledWith(EVENTS[5], "2026-10-20");
    expect(maybe("sc-more-popover")).toBeNull();
  });

  it("Esc 关闭「还有 k 项」浮层", async () => {
    view = await mount(<ScheduleCalendar {...props()} />);
    await click(q("sc-more-2026-10-20"));
    expect(maybe("sc-more-popover")).not.toBeNull();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(maybe("sc-more-popover")).toBeNull();
  });

  it("打开「还有 k 项」后焦点进浮层第一枚事项;Esc 后回到入口按钮", async () => {
    view = await mount(<ScheduleCalendar {...props({ onEventClick: () => undefined })} />);
    const more = q("sc-more-2026-10-20");
    more.focus();
    await click(more);
    const popover = q("sc-more-popover");
    expect(document.activeElement).toBe(popover.querySelector("button"));
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(document.activeElement).toBe(more);
  });

  it("纯展示事项时焦点落在浮层本身", async () => {
    view = await mount(<ScheduleCalendar {...props()} />);
    await click(q("sc-more-2026-10-20"));
    expect(document.activeElement).toBe(q("sc-more-popover"));
  });

  it("日期格只有一个 Tab 停靠点,方向键移动焦点(左右 ±1、上下 ±7)", async () => {
    view = await mount(<ScheduleCalendar {...props()} />);
    const stops = document.querySelectorAll("[data-test-id^='sc-day-'][tabindex='0']");
    expect(stops).toHaveLength(1);
    expect(stops[0]).toBe(q("sc-day-2026-10-17"));
    const press = async (key: string) => {
      await act(async () => {
        (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      });
    };
    q("sc-day-2026-10-17").focus();
    await press("ArrowRight");
    expect(document.activeElement).toBe(q("sc-day-2026-10-18"));
    await press("ArrowDown");
    expect(document.activeElement).toBe(q("sc-day-2026-10-25"));
  });

  it("带偏移的事项按 timeZone 归日(默认东八区)", async () => {
    const late = [{ id: "late", start: "2026-10-17T16:30:00Z", title: "夜班" }];
    view = await mount(<ScheduleCalendar {...props({ events: late })} />);
    expect(maybe("sc-event-late-2026-10-18")).not.toBeNull();
    await view.unmount();
    view = await mount(<ScheduleCalendar {...props({ events: late, timeZone: "UTC" })} />);
    expect(maybe("sc-event-late-2026-10-17")).not.toBeNull();
  });

  it("日期按钮与事项按钮是兄弟,不嵌套;点日期改选中", async () => {
    const onChange = vi.fn();
    view = await mount(<ScheduleCalendar {...props({ onChange, onEventClick: () => undefined })} />);
    const day = q("sc-day-2026-10-15");
    expect(day.querySelector("button")).toBeNull();
    expect(q("sc-event-trip-2026-10-15").tagName).toBe("BUTTON");
    await click(day);
    expect(onChange).toHaveBeenCalledWith("2026-10-15");
    expect(q("sc-day-2026-10-15").getAttribute("data-selected")).toBe("true");
  });

  it("没有 onEventClick 时事项是纯展示", async () => {
    view = await mount(<ScheduleCalendar {...props()} />);
    expect(q("sc-event-trip-2026-10-14").tagName).toBe("SPAN");
  });

  it("onRangeChange:挂载时报整页范围(含补位),翻页后再报", async () => {
    const onRangeChange = vi.fn();
    view = await mount(<ScheduleCalendar {...props({ onRangeChange })} />);
    expect(onRangeChange).toHaveBeenLastCalledWith({ start: "2026-09-28", end: "2026-11-01", view: "month" });
    await click(q("sc-next"));
    expect(onRangeChange).toHaveBeenLastCalledWith({ start: "2026-10-26", end: "2026-12-06", view: "month" });
  });

  it("renderEvent 替换事项内容,点击与测试钩子仍在", async () => {
    view = await mount(<ScheduleCalendar {...props({ renderEvent: (event, ctx) => <i data-custom={ctx.date}>{event.title}</i> })} />);
    expect(q("sc-event-trip-2026-10-15").querySelector("i[data-custom='2026-10-15']")?.textContent).toBe("出差");
  });

  it("英文目录与逐键覆盖", async () => {
    view = await mount(<ScheduleCalendar {...props({ locale: "en", labels: { today: "Now" } })} />);
    expect(q("sc-more-2026-10-20").textContent).toBe("3 more");
    expect(q("sc-today").textContent).toBe("Now");
  });
});

describe("ScheduleCalendar 周视图", () => {
  it("7 行议程,每天列出全部事项(带时刻),日期块是按钮、事项在旁边", async () => {
    const onEventClick = vi.fn();
    view = await mount(<ScheduleCalendar {...props({ defaultView: "week", value: "2026-10-20", onEventClick })} />);
    expect(q("sc").getAttribute("data-view")).toBe("week");
    expect(q("sc-grid").getAttribute("data-layout")).toBe("agenda");
    const row = q("sc-row-2026-10-20");
    expect(row.tagName).toBe("DIV");
    expect(row.querySelectorAll("[data-part='schedule-event']")).toHaveLength(5);
    expect(row.textContent).toContain("09:00");
    await click(row.querySelector("[data-event-id='b']") as Element);
    expect(onEventClick).toHaveBeenCalledWith(EVENTS[2], "2026-10-20");
    expect(q("sc-row-2026-10-21").textContent).toContain("无日程");
    expect(row.querySelector("[data-part='agenda-separator']")).not.toBeNull();
    expect(q("sc-grid").className.split(/\s+/)).toEqual(expect.arrayContaining(["divide-y", "divide-hairline"]));
  });

  it("议程里上下键按天移动焦点", async () => {
    view = await mount(<ScheduleCalendar {...props({ defaultView: "week", value: "2026-10-20" })} />);
    q("sc-day-2026-10-20").focus();
    await act(async () => {
      q("sc-day-2026-10-20").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    });
    expect(document.activeElement).toBe(q("sc-day-2026-10-21"));
  });

  it("切换视图回调;非受控时内部切换", async () => {
    const onViewChange = vi.fn();
    view = await mount(<ScheduleCalendar {...props({ onViewChange })} />);
    await click(q("sc-view").querySelector("[data-view-option='week']") as Element);
    expect(onViewChange).toHaveBeenCalledWith("week");
    expect(q("sc").getAttribute("data-view")).toBe("week");
  });
});

describe("ScheduleCalendar 紧凑布局", () => {
  it("缺省周议程;月视图改为圆点 + 选中日列表", async () => {
    view = await mount(
      <CompactLayoutProvider compact>
        <ScheduleCalendar {...props({ defaultView: undefined, value: "2026-10-20" })} />
      </CompactLayoutProvider>,
    );
    expect(q("sc").getAttribute("data-view")).toBe("week");
    await click(q("sc-view").querySelector("[data-view-option='month']") as Element);
    expect(q("sc").getAttribute("data-view")).toBe("month");
    expect(maybe("sc-cell-2026-10-20")).toBeNull();
    expect(q("sc-day-2026-10-20").querySelector("[aria-hidden='true'] span")).not.toBeNull();
    expect(q("sc-day-list").querySelectorAll("[data-part='schedule-event']")).toHaveLength(5);
  });

  it("宽屏缺省月视图", async () => {
    view = await mount(<ScheduleCalendar {...props({ defaultView: undefined })} />);
    expect(q("sc").getAttribute("data-view")).toBe("month");
  });
});

describe("ScheduleCalendar 其它", () => {
  it("motion=\"none\" 下选中底色不用动画组件", async () => {
    view = await mount(<ScheduleCalendar {...props({ motion: "none" })} />);
    expect(q("sc-day-2026-10-17").querySelector("[data-pill='motion']")).toBeNull();
    await view.unmount();
    view = await mount(<ScheduleCalendar {...props()} />);
    expect(q("sc-day-2026-10-17").querySelector("[data-pill='motion']")).not.toBeNull();
  });

  it("水合前(today 为 null)且没给日期时不渲染", async () => {
    view = await mount(<ScheduleCalendar {...props({ today: null })} />);
    expect(maybe("sc")).toBeNull();
  });

  it("文案目录 zh / en 键一致", () => {
    expect(Object.keys(SCHEDULE_CALENDAR_LABEL_CATALOG.en).sort()).toEqual(Object.keys(SCHEDULE_CALENDAR_LABEL_CATALOG["zh-CN"]).sort());
  });
});

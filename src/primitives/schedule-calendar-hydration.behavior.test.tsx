// @vitest-environment happy-dom
/**
 * 用户风险:手机打开 SSR 页面时,水合帧还不知道是不是紧凑布局,先按月视图报一次范围、再按周报一次,
 * 宿主白拉一整月数据。布局判定出来之前不应上报。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const layout = vi.hoisted(() => ({ state: null as boolean | null }));

vi.mock("./use-compact-layout", () => ({ useCompactLayoutState: () => layout.state }));

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ScheduleCalendar, type ScheduleCalendarProps } from "./schedule-calendar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  layout.state = null;
});

function props(overrides: Partial<ScheduleCalendarProps> = {}): ScheduleCalendarProps {
  return { events: [], today: "2026-10-17", testId: "sc", ...overrides };
}

describe("ScheduleCalendar 水合帧的范围上报", () => {
  it("紧凑布局未知时不报;判定为紧凑后只报一次周范围", async () => {
    const onRangeChange = vi.fn();
    view = await mount(<ScheduleCalendar {...props({ onRangeChange })} />);
    expect(onRangeChange).not.toHaveBeenCalled();
    layout.state = true;
    await view?.rerender(<ScheduleCalendar {...props({ onRangeChange })} />);
    expect(onRangeChange).toHaveBeenCalledTimes(1);
    expect(onRangeChange).toHaveBeenCalledWith({ start: "2026-10-12", end: "2026-10-18", view: "week" });
  });

  it("判定为不紧凑时报一次月范围", async () => {
    const onRangeChange = vi.fn();
    view = await mount(<ScheduleCalendar {...props({ onRangeChange })} />);
    layout.state = false;
    await view?.rerender(<ScheduleCalendar {...props({ onRangeChange })} />);
    expect(onRangeChange).toHaveBeenCalledTimes(1);
    expect(onRangeChange).toHaveBeenCalledWith({ start: "2026-09-28", end: "2026-11-01", view: "month" });
  });

  it("给了 defaultView 时不等布局,挂载即报", async () => {
    const onRangeChange = vi.fn();
    view = await mount(<ScheduleCalendar {...props({ onRangeChange, defaultView: "month" })} />);
    expect(onRangeChange).toHaveBeenCalledTimes(1);
  });
});

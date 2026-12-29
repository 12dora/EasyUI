// @vitest-environment happy-dom
/**
 * 用户风险:时间区间的步长 / 秒 / 禁用时段 / order 不生效、带秒的值被截成 HH:mm。渲染真实 antd(不 mock)。
 */
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldTimeRangePicker, type FieldTimeRange, type FieldTimeRangePickerProps } from "./field-adapter-time-range";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

/** rc-trigger 在 mousedown 判定:发完整指针序列。 */
async function press(element: Element): Promise<void> {
  await act(async () => {
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
      element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
    }
  });
  await settle(50);
}

async function enter(target: Element): Promise<void> {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true } as KeyboardEventInit));
  });
  await settle(20);
}

function columns(): HTMLElement[][] {
  return Array.from(document.querySelectorAll<HTMLElement>(".ant-picker-time-panel-column"), (column) => Array.from(column.querySelectorAll<HTMLElement>(".ant-picker-time-panel-cell")));
}

/** 像宿主一样保存值:antd 区间选择器在受控值不更新时会回退,onChange 序列不可信。 */
function Held({ initial = null, onChange, ...rest }: Omit<FieldTimeRangePickerProps, "value"> & { initial?: FieldTimeRange | null }) {
  const [value, setValue] = useState<FieldTimeRange | null>(initial);
  return (
    <FieldTimeRangePicker
      {...rest}
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
}

/** 依次输入开始、结束并回车确认。 */
async function enterRange(host: HTMLElement, start: string, end: string): Promise<void> {
  const from = byTestId(host, "hours-start") as HTMLInputElement;
  await act(async () => from.focus());
  await press(from);
  await fill(from, start);
  await enter(from);
  const to = byTestId(host, "hours-end") as HTMLInputElement;
  await fill(to, end);
  await enter(to);
}

describe("FieldTimeRangePicker 步长 / 秒 / 禁用时段", () => {
  it("hourStep 与 minuteStep 只列步长上的刻度", async () => {
    view = await mount(<FieldTimeRangePicker testId="hours" hourStep={6} minuteStep={15} />);
    await press(byTestId(view.host, "hours-start"));
    const [hours, minutes] = columns();
    expect(hours).toHaveLength(4);
    expect(minutes).toHaveLength(4);
  });

  it('format="HH:mm:ss":显示并写回秒,secondStep 生效', async () => {
    const onChange = vi.fn();
    view = await mount(<Held testId="hours" format="HH:mm:ss" secondStep={15} initial={["09:00:30", "18:30:15"]} onChange={onChange} />);
    expect((byTestId(view.host, "hours-start") as HTMLInputElement).value).toBe("09:00:30");
    expect((byTestId(view.host, "hours-end") as HTMLInputElement).value).toBe("18:30:15");
    await press(byTestId(view.host, "hours-start"));
    expect(columns()[2]).toHaveLength(4);
    await enterRange(view.host, "10:15:45", "18:30:15");
    expect(onChange).toHaveBeenLastCalledWith(["10:15:45", "18:30:15"]);
  });

  it("缺省格式仍丢秒", async () => {
    view = await mount(<FieldTimeRangePicker testId="hours" value={["09:00:30", "18:30:15"]} />);
    expect((byTestId(view.host, "hours-start") as HTMLInputElement).value).toBe("09:00");
  });

  it("disabledTime:收到字符串时刻与开始 / 结束,返回的小时被禁用", async () => {
    const disabledTime = vi.fn(() => ({ disabledHours: () => [0, 1, 2] }));
    view = await mount(<FieldTimeRangePicker testId="hours" disabledTime={disabledTime} />);
    await press(byTestId(view.host, "hours-start"));
    expect(disabledTime).toHaveBeenCalledWith(expect.stringMatching(/^\d{2}:\d{2}$/), "start");
    const disabled = (columns()[0] ?? []).filter((cell) => cell.classList.contains("ant-picker-time-panel-cell-disabled"));
    expect(disabled).toHaveLength(3);
  });
});

describe("FieldTimeRangePicker order", () => {
  it("缺省 true:结束早于开始时对调后回调", async () => {
    const onChange = vi.fn();
    view = await mount(<Held testId="hours" onChange={onChange} />);
    await enterRange(view.host, "18:00", "09:00");
    expect(onChange).toHaveBeenLastCalledWith(["09:00", "18:00"]);
  });

  it("false:保留选择顺序", async () => {
    const onChange = vi.fn();
    view = await mount(<Held testId="hours" order={false} onChange={onChange} />);
    await enterRange(view.host, "18:00", "09:00");
    expect(onChange).toHaveBeenLastCalledWith(["18:00", "09:00"]);
  });
});

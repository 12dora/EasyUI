// @vitest-environment happy-dom
/**
 * 用户风险:时间选择的步长 / 秒 / 禁用时段不生效、带秒的值被截成 HH:mm;颜色选择的受控空值变成非受控(显示旧色);
 * 显式 `disabled={false}` 盖掉 Form 的禁用(保存中仍可编辑)。渲染真实 antd(不 mock)。
 */
import { Form, type FormInstance } from "antd";
import { act, createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldColorPicker, FieldTimePicker, parseTimeString, toTimeString } from "./field-adapters-more";
import { TreePicker } from "./tree-picker";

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

function timeInput(): HTMLInputElement {
  const input = view?.host.querySelector<HTMLInputElement>("input[data-test-id='time']") ?? view?.host.querySelector<HTMLInputElement>("[data-test-id='time'] input");
  if (!input) throw new Error("no time input");
  return input;
}

describe("FieldTimePicker 步长 / 秒 / 禁用时段", () => {
  it("hourStep 与 minuteStep 只列步长上的刻度", async () => {
    view = await mount(<FieldTimePicker testId="time" hourStep={6} minuteStep={15} />);
    await press(timeInput());
    const [hours, minutes] = columns();
    expect(hours).toHaveLength(4);
    expect(minutes).toHaveLength(4);
  });

  it('format="HH:mm:ss":显示并写回秒,secondStep 生效', async () => {
    const form = createRef<FormInstance<{ time?: string | null }>>();
    view = await mount(
      <Form ref={form} initialValues={{ time: "09:00:30" }}>
        <Form.Item name="time">
          <FieldTimePicker testId="time" format="HH:mm:ss" secondStep={15} />
        </Form.Item>
      </Form>,
    );
    const input = timeInput();
    expect(input.value).toBe("09:00:30");
    await act(async () => input.focus());
    await press(input);
    expect(columns()[2]).toHaveLength(4);
    await fill(input, "10:15:45");
    await enter(input);
    expect(form.current?.getFieldValue("time")).toBe("10:15:45");
  });

  it("缺省格式仍丢秒", async () => {
    view = await mount(<FieldTimePicker testId="time" value="09:00:30" />);
    expect(timeInput().value).toBe("09:00");
  });

  it("disabledTime:收到字符串时刻,返回的小时被禁用", async () => {
    const disabledTime = vi.fn(() => ({ disabledHours: () => [0, 1, 2] }));
    view = await mount(<FieldTimePicker testId="time" disabledTime={disabledTime} />);
    await press(timeInput());
    expect(disabledTime).toHaveBeenCalledWith(expect.stringMatching(/^\d{2}:\d{2}$/));
    const disabled = (columns()[0] ?? []).filter((cell) => cell.classList.contains("ant-picker-time-panel-cell-disabled"));
    expect(disabled).toHaveLength(3);
  });
});

describe("FieldColorPicker 空值", () => {
  const cleared = () => byTestId(view!.host, "color").querySelector(".ant-color-picker-clear");

  it.each([null, ""])("受控 %j:点预设色回调 onChange,宿主不更新时触发器保持为空", async (empty) => {
    const onChange = vi.fn();
    view = await mount(<FieldColorPicker testId="color" value={empty} onChange={onChange} />);
    expect(cleared()).not.toBeNull();
    await press(byTestId(view.host, "color"));
    const swatch = document.querySelector(".ant-color-picker-presets-color");
    if (!swatch) throw new Error("no preset");
    await press(swatch);
    expect(onChange).toHaveBeenCalledWith("#1F5EFF");
    expect(cleared()).not.toBeNull();
  });

  it("有色值时显示 hex", async () => {
    view = await mount(<FieldColorPicker testId="color" value="#1F5EFF" />);
    expect(byTestId(view.host, "color").textContent?.toUpperCase()).toContain("1F5EFF");
    expect(cleared()).toBeNull();
  });
});

describe("时间换算函数保持单参数", () => {
  it("可直接交给 map", () => {
    expect(["09:05", "10:30"].map(parseTimeString).map(toTimeString)).toEqual(["09:05", "10:30"]);
  });
});

describe("显式 disabled={false} 不盖掉 Form 的禁用", () => {
  it("FieldTimePicker / FieldColorPicker / TreePicker", async () => {
    view = await mount(
      <Form disabled>
        <FieldTimePicker testId="time" disabled={false} />
        <FieldColorPicker testId="color" disabled={false} />
        <TreePicker<{ id: string; name: string }> data={[{ id: "a", name: "甲" }]} getLabel={(node) => node.name} disabled={false} onChange={() => undefined} testId="tree" />
      </Form>,
    );
    expect(view.host.querySelector(".ant-picker-disabled")).not.toBeNull();
    expect(byTestId(view.host, "color").classList.contains("ant-color-picker-trigger-disabled")).toBe(true);
    expect(view.host.querySelector(".ant-select-disabled")).not.toBeNull();
  });
});

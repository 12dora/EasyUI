// @vitest-environment happy-dom
/**
 * 用户风险:FormField 里的裸 antd 控件出错时没有红框;或者为了认控件把日期 / 颜色 / 级联整套实现拉进只有输入框的表单页。
 * 认法不靠 displayName(生产构建里 antd 不带),这里逐个核对认得的控件与不该认的组件。
 */
import { AutoComplete, Button, Cascader, ColorPicker, DatePicker, Form, Input, InputNumber, Mentions, Popover, Select, TimePicker, TreeSelect } from "antd";
import { describe, expect, it } from "vitest";

import { FieldDatePicker, FieldRangePicker } from "./field-adapter-date";
import { FieldInput, FieldTextArea } from "./field-adapter-input";
import { FieldSelect } from "./field-adapter-select";
import { withField } from "./field-adapters";
import { isBareStatusControl } from "./form-field-status";

describe("isBareStatusControl", () => {
  it.each([
    ["Input", Input],
    ["Input.TextArea", Input.TextArea],
    ["Input.Password", Input.Password],
    ["Input.Search", Input.Search],
    ["Input.OTP", Input.OTP],
    ["Select", Select],
    ["AutoComplete", AutoComplete],
    ["Cascader", Cascader],
    ["TreeSelect", TreeSelect],
    ["Mentions", Mentions],
    ["DatePicker", DatePicker],
    ["TimePicker", TimePicker],
  ] as const)("认得裸 %s", (_name, type) => {
    expect(isBareStatusControl(type)).toBe(true);
  });

  it.each([
    ["FieldInput", FieldInput],
    ["FieldTextArea", FieldTextArea],
    ["FieldSelect", FieldSelect],
    ["FieldDatePicker", FieldDatePicker],
    ["FieldRangePicker", FieldRangePicker],
    ["withField(Cascader)", withField(Cascader)],
  ] as const)("库的适配件 %s 自己接错误态,不补", (_name, type) => {
    expect(isBareStatusControl(type)).toBe(false);
  });

  it.each([
    ["Form", Form],
    ["Button", Button],
    ["Popover", Popover],
    ["InputNumber", InputNumber],
    ["ColorPicker", ColorPicker],
    ["DatePicker.RangePicker", DatePicker.RangePicker],
    ["TimePicker.RangePicker", TimePicker.RangePicker],
  ] as const)("%s 不补(无可辨认静态成员,或不认 status prop)", (_name, type) => {
    expect(isBareStatusControl(type)).toBe(false);
  });

  it("宿主函数组件挂了同名静态成员也不算;字符串标签 / 空值不算", () => {
    const HostPicker = Object.assign(() => null, { RangePicker: () => null, WeekPicker: () => null, generatePicker: () => null });
    expect(isBareStatusControl(HostPicker)).toBe(false);
    expect(isBareStatusControl("input")).toBe(false);
    expect(isBareStatusControl(null)).toBe(false);
    expect(isBareStatusControl(undefined)).toBe(false);
  });
});

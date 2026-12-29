"use client";

/** `FieldDatePicker` / `FieldRangePicker`:antd `DatePicker` 接入 `Field`(连线见 field-adapters.tsx),单独成文件,不用日期的页面不加载 rc-picker。 */

import { DatePicker } from "antd";

import type { FormGridSpan } from "../primitives/form-grid";
import type { FieldDatePickerComponent, FieldRangePickerComponent } from "./field-adapter-types";
import { fieldControl, type FieldControlOptions } from "./field-adapters";
import { withQuickRanges, type WiredRangePicker } from "./field-range-quick";
import { withFormFieldDefaultSpan } from "./form-field-traits";

/** 区间包装件(含 `FieldDatePicker.RangePicker`)加快捷区间。 */
function finishRange<C>(wired: C): C {
  return withQuickRanges(wired as unknown as WiredRangePicker) as unknown as C;
}

/** 日期类选择器:面板展开期间进 Esc 层栈,区间加快捷区间。 */
const DATE_MODE: FieldControlOptions = { popup: true, finishRange };

/** 日期:缺省 1 列,带时间(`showTime`)2 列;静态成员 `FieldDatePicker.RangePicker` 与 `FieldRangePicker` 一样 2 列。 */
function withDateSpans<C extends { RangePicker?: unknown }>(picker: C): C {
  const range = picker.RangePicker;
  if (typeof range === "function" || (typeof range === "object" && range !== null)) withFormFieldDefaultSpan(range, 2);
  return withFormFieldDefaultSpan(picker, (props: { showTime?: unknown }): FormGridSpan => (props.showTime ? 2 : 1));
}

export const FieldDatePicker = /* @__PURE__ */ withDateSpans(fieldControl<FieldDatePickerComponent>(DatePicker, "FieldDatePicker", { ...DATE_MODE, anchor: "single" }));
/**
 * `testId` 写在两个输入框上:`${testId}-start` / `${testId}-end`;`quickRanges` 加快捷区间。日期类选择器(含 `FieldDatePicker.*` 静态成员)面板展开期间进 Esc 层栈。
 * 缺省 2 列(两个日期 + 分隔符)。
 */
export const FieldRangePicker = /* @__PURE__ */ withFormFieldDefaultSpan(fieldControl<FieldRangePickerComponent>(DatePicker.RangePicker, "FieldRangePicker", { ...DATE_MODE, anchor: "range" }), 2);

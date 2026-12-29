"use client";

/**
 * `FieldTimeRangePicker`:时间区间选择(antd `TimePicker.RangePicker`),值与 `FieldTimePicker` 一样是 "HH:mm" 字符串(`format="HH:mm:ss"` 时带秒):
 *
 *   <FieldTimeRangePicker value={["09:00", "18:00"]} onChange={setRange} minuteStep={15} />
 *
 * - 值 `[开始, 结束]`,两端都选好才回调;清空回 `null`;`order` 缺省 true(结束早于开始时自动对调),给 false 保留选择顺序;
 * - `hourStep` / `minuteStep` / `secondStep`(秒需 `format="HH:mm:ss"`)与 `disabledTime(time, "start" | "end")`(返回禁用的时 / 分 / 秒);
 * - 选中即生效(不需确认);触屏设备输入框只读,不弹软键盘;
 * - `testId` 写在两个输入框上:`${testId}-start` / `${testId}-end`(同 `FieldRangePicker`);
 *   两个输入框的可访问名称各自独立(开始 / 结束时间,随语言):给了 `aria-label` 时为「该名称 开始时间」,否则带上 Field 的标签;
 * - 接入 `Field` / `FormField`(id / aria / 错误态 / 尺寸),面板展开期间进 Esc 层栈;`disabled` 只在为 true 时下发。
 */

import { TimePicker } from "antd";
import type { GetRef, TimePickerProps } from "antd";
import type { Dayjs } from "dayjs";
import type { FocusEventHandler, Ref } from "react";

import type { UiLocale } from "../label-locale";
import { useFieldContext } from "../primitives/field-context";
import { useMediaQuery } from "../primitives/media-query-store";
import { usePopupEscape, type PopupOpenProps } from "../primitives/use-popup-escape";
import { useDefaultLabels } from "../use-default-labels";
import { useFieldExtraProps, type FieldExtraOwnProps } from "./field-extra-common";
import { FIELD_TIME_RANGE_PICKER_LABEL_CATALOG, type FieldTimeRangePickerLabels } from "./field-extra-labels";
import { formatTime, parseTime, rangeDisabledTime, type FieldDisabledTimes, type FieldTimeFormat } from "./field-adapters-more-time";
import { useRangeAnchors } from "./field-range-anchors";
import { withFormFieldDefaultSpan } from "./form-field-traits";

/** 时间区间:`[开始, 结束]`,都是 "HH:mm"。 */
export type FieldTimeRange = readonly [string, string];

export interface FieldTimeRangePickerProps extends FieldExtraOwnProps, PopupOpenProps {
  value?: FieldTimeRange | null;
  onChange?: (value: [string, string] | null) => void;
  /** 值与显示的格式;缺省 "HH:mm",要选秒给 "HH:mm:ss"。 */
  format?: FieldTimeFormat;
  hourStep?: TimePickerProps["hourStep"];
  /** 分钟步长。 */
  minuteStep?: TimePickerProps["minuteStep"];
  /** 秒步长;仅 `format="HH:mm:ss"` 时有秒列。 */
  secondStep?: TimePickerProps["secondStep"];
  /** 禁用的时 / 分 / 秒;收到当前面板的时刻与正在编辑开始还是结束。 */
  disabledTime?: (time: string, range: "start" | "end") => FieldDisabledTimes;
  /** 结束早于开始时是否自动对调;缺省 true(antd 同)。 */
  order?: boolean;
  /** 缺省 true。 */
  allowClear?: boolean;
  onFocus?: FocusEventHandler<HTMLElement>;
  /** `FormField validateTrigger="onBlur"` 靠它校验。 */
  onBlur?: FocusEventHandler<HTMLElement>;
  /** antd 区间选择器实例(`focus()` / `blur()` / `nativeElement`)。 */
  ref?: Ref<GetRef<typeof TimePicker.RangePicker>>;
  /** 缺省取 `FIELD_TIME_RANGE_PICKER_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<FieldTimeRangePickerLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
}

function pickerValue(value: FieldTimeRange | null | undefined, format: FieldTimeFormat): [Dayjs, Dayjs] | null {
  const start = parseTime(value?.[0], format);
  const end = parseTime(value?.[1], format);
  return start && end ? [start, end] : null;
}

/** 两端都有效才产出区间,否则 `null`(一端被清空等同清空)。 */
function rangeString(dates: readonly (Dayjs | null | undefined)[] | null, format: FieldTimeFormat): [string, string] | null {
  const start = formatTime(dates?.[0], format);
  const end = formatTime(dates?.[1], format);
  return start && end ? [start, end] : null;
}

/** 时间区间选择:缺省 2 列(两个时间 + 分隔符)。 */
export const FieldTimeRangePicker = /* @__PURE__ */ withFormFieldDefaultSpan(function FieldTimeRangePicker(props: FieldTimeRangePickerProps) {
  const labels = useDefaultLabels(FIELD_TIME_RANGE_PICKER_LABEL_CATALOG, props.labels, props.locale);
  const coarse = useMediaQuery("(pointer: coarse)");
  const wired = useFieldExtraProps(props, true);
  const opener = usePopupEscape(props);
  const format = props.format ?? "HH:mm";
  const field = useFieldContext();
  const ref = useRangeAnchors(props.testId, props.ref as Ref<unknown> | undefined, { start: labels.start, end: labels.end, group: props["aria-label"], labelId: field?.labelId }, wired.id);
  return (
    <TimePicker.RangePicker
      {...wired}
      {...opener}
      ref={ref}
      className={props.className}
      allowClear={props.allowClear}
      format={format}
      hourStep={props.hourStep}
      minuteStep={props.minuteStep}
      secondStep={props.secondStep}
      disabledTime={rangeDisabledTime(props.disabledTime, format)}
      order={props.order}
      needConfirm={false}
      inputReadOnly={coarse}
      placeholder={[labels.start, labels.end]}
      value={pickerValue(props.value, format)}
      onFocus={props.onFocus}
      onBlur={props.onBlur}
      onChange={(dates) => props.onChange?.(rangeString(dates, format))}
    />
  );
}, 2);

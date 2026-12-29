"use client";

/**
 * `FieldTimePicker`:"HH:mm" 字符串进出的时间选择(antd `TimePicker`),单独成文件,不用时间的页面不加载 rc-picker。
 *
 *   <FieldTimePicker value="09:30" onChange={setTime} minuteStep={15} />
 *
 * 面板展开期间进 Esc 层栈;动效跟随 EasyAntdConfig 的 MotionPolicy 镜像,不单独处理。
 */

import { TimePicker, type TimePickerProps } from "antd";

import type { UiLocale } from "../label-locale";
import { useMediaQuery } from "../primitives/media-query-store";
import { usePopupEscape } from "../primitives/use-popup-escape";
import { useDefaultLabels } from "../use-default-labels";
import { useAntdFieldProps, type AntdFieldOwnProps } from "./field-adapters";
import { FIELD_TIME_PICKER_LABEL_CATALOG, type FieldTimePickerLabels } from "./field-adapters-more-labels";
import { formatTime, parseTime, singleDisabledTime, type FieldDisabledTimes, type FieldTimeFormat } from "./field-adapters-more-time";
import { withFormFieldDefaultSpan } from "./form-field-traits";

/** 弹层控件(时间 / 颜色)共用的 props:面板展开期间进 Esc 层栈。 */
export interface PopupFieldProps extends AntdFieldOwnProps {
  disabled?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  "aria-label"?: string;
}

export interface FieldTimePickerProps extends PopupFieldProps {
  /** "HH:mm"(`format="HH:mm:ss"` 时 "HH:mm:ss");空为未选。 */
  value?: string | null;
  onChange?: (value: string | null) => void;
  /** 值与显示的格式;缺省 "HH:mm",要选秒给 "HH:mm:ss"。 */
  format?: FieldTimeFormat;
  hourStep?: TimePickerProps["hourStep"];
  minuteStep?: TimePickerProps["minuteStep"];
  /** 秒步长;仅 `format="HH:mm:ss"` 时有秒列。 */
  secondStep?: TimePickerProps["secondStep"];
  /** 禁用的时 / 分 / 秒;收到当前面板的时刻(同 `format` 的字符串)。 */
  disabledTime?: (time: string) => FieldDisabledTimes;
  placeholder?: string;
  allowClear?: boolean;
  labels?: Partial<FieldTimePickerLabels>;
  locale?: UiLocale;
}

/** 时间选择:"HH:mm"(可选 "HH:mm:ss")进出,选中即生效(不需确认);触屏设备输入框只读,不弹软键盘。缺省 1 列。 */
export const FieldTimePicker = /* @__PURE__ */ withFormFieldDefaultSpan(function FieldTimePicker({ value, onChange, labels: own, locale, format = "HH:mm", hourStep, minuteStep, secondStep, disabledTime, placeholder, ...rest }: FieldTimePickerProps) {
  const labels = useDefaultLabels(FIELD_TIME_PICKER_LABEL_CATALOG, own, locale);
  const coarse = useMediaQuery("(pointer: coarse)");
  const wired = useAntdFieldProps(rest);
  const opener = usePopupEscape(rest);
  return (
    <TimePicker
      aria-label={rest["aria-label"]}
      className={rest.className}
      disabled={rest.disabled ? true : undefined}
      allowClear={rest.allowClear}
      {...wired}
      id={typeof rest.id === "string" ? rest.id : wired.id}
      {...opener}
      format={format}
      hourStep={hourStep}
      minuteStep={minuteStep}
      secondStep={secondStep}
      disabledTime={singleDisabledTime(disabledTime, format)}
      needConfirm={false}
      inputReadOnly={coarse}
      placeholder={placeholder ?? labels.placeholder}
      value={parseTime(value, format)}
      onChange={(next) => onChange?.(formatTime(next, format))}
    />
  );
}, 1);

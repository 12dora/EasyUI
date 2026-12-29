"use client";

/**
 * `FieldSlider`:数字进出的滑块(antd `Slider`),可带右侧数字框;单独成文件。
 *
 *   <FieldSlider value={60} onChange={setValue} withInput />
 */

import { InputNumber, Slider } from "antd";
import { useLayoutEffect, type Ref, type RefObject } from "react";

import { inputAutoComplete } from "../autocomplete-default";
import { roundDecimal } from "../decimal-round";
import { useFieldContext } from "../primitives/field-context";
import { useAntdFieldProps, type AntdFieldOwnProps, type AntdFieldProps } from "./field-adapters";
import { useFieldFocusHandle, type FieldFocusHandle } from "./field-focus-handle";
import { useSliderLabelId } from "./field-slider-label";
import { withFormFieldDefaultSpan } from "./form-field-traits";

export interface FieldSliderProps extends AntdFieldOwnProps {
  value?: number;
  onChange?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  /** 提示气泡与读屏的数值文字;缺省有 `unit` 时为 `${值}${unit}`。 */
  formatter?: (value: number) => string;
  /** 单位(如 `%`、`px`):作数字输入框的后缀,并成为提示气泡 / `aria-valuetext` 的缺省文字(给了 `formatter` 以它为准)。 */
  unit?: string;
  /** 刻度文字,如 `{ 0: "稀", 100: "密" }`:只收「数值 → 文字」。 */
  marks?: { [value: number]: string };
  /** 右侧附带数字输入框(手机上精确输入)。 */
  withInput?: boolean;
  className?: string;
  "aria-label"?: string;
  /** 焦点句柄(`form.focusField` / `scrollToField({ focus: true })` 聚焦到手柄)。 */
  ref?: Ref<FieldFocusHandle>;
}

/** 属性已是目标值时不写(不触发属性变更 / 样式重算);`null` 表示去掉。 */
function syncAttribute(element: Element, name: string, value: string | null): void {
  if (element.getAttribute(name) === value) return;
  if (value === null) element.removeAttribute(name);
  else element.setAttribute(name, value);
}

/** antd 手柄不收 aria-describedby / aria-invalid:落到容器里的 role=slider 上(Field 的提示 / 错误照样读出)。只在这两个值变化时同步。 */
function useHandleAria(ref: RefObject<HTMLDivElement | null>, describedBy: string | undefined, invalid: true | undefined) {
  useLayoutEffect(() => {
    const handle = ref.current?.querySelector("[role='slider']");
    if (!handle) return;
    syncAttribute(handle, "aria-describedby", describedBy ?? null);
    syncAttribute(handle, "aria-invalid", invalid ? "true" : null);
  }, [ref, describedBy, invalid]);
}

/** 提示 / 读屏文字:`formatter` 优先,否则有 `unit` 拼 `${值}${unit}`,都没有走 antd 缺省。 */
function valueTextOf(formatter: FieldSliderProps["formatter"], unit: string | undefined): ((value: number) => string) | undefined {
  if (formatter) return formatter;
  return unit ? (next) => `${next}${unit}` : undefined;
}

/** 数字框小数位跟 `step` 走:整数步长只收整数，0.5 收一位，以此类推(与滑块取值同一粒度)。 */
function precisionOf(step: number | undefined): number {
  if (step === undefined) return 0;
  const text = String(step);
  const dot = text.indexOf(".");
  return dot < 0 ? 0 : text.length - dot - 1;
}

/** 滑块右侧数字框:与滑块同一 min/max/step/disabled,小数位跟 `step` 走。 */
function SliderNumberInput({
  show,
  min,
  max,
  step,
  disabled,
  value,
  onChange,
  unit,
  labelledBy,
  wired,
  ariaLabel,
  testId,
}: {
  show: boolean | undefined;
  min: number;
  max: number;
  step: number | undefined;
  disabled: boolean | undefined;
  value: number | undefined;
  onChange: FieldSliderProps["onChange"];
  unit: string | undefined;
  labelledBy: string | undefined;
  wired: AntdFieldProps;
  ariaLabel: string | undefined;
  testId: string | undefined;
}) {
  if (!show) return null;
  return (
    <InputNumber
      min={min}
      max={max}
      step={step}
      precision={precisionOf(step)}
      disabled={disabled ? true : undefined}
      value={value}
      onChange={(next) => typeof next === "number" && onChange?.(roundDecimal(next, precisionOf(step)))}
      suffix={unit}
      autoComplete={inputAutoComplete(undefined, undefined)}
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      aria-describedby={wired["aria-describedby"]}
      aria-invalid={wired["aria-invalid"]}
      status={wired.status}
      size={wired.size}
      data-test-id={testId ? `${testId}-input` : undefined}
    />
  );
}

/**
 * 带刻度文字时两侧各留 1rem:端点刻度文字以端点为中心居中,antd 只给轨道留了 6px 外边距,
 * 「稀 / 密」「Sparse / Dense」这类端点文字的外半边会伸出控件槽、造成横向溢出;留白后外半边(≤ 22px,约 3 个汉字宽)落在槽内。
 */
const MARKS_INSET_CLASS = "px-4";

/**
 * 滑块:aria 属性落在手柄上。手柄的名称来源按序:
 * 1. 库 `Field` 的标签(`aria-labelledby` 指向它的 labelId);
 * 2. 调用方给的 `aria-label`;
 * 3. 裸 antd `Form.Item` 里按控件 id 反查该 `Form.Item` 的 `<label for>`,用它的 id 做 `aria-labelledby`(缺 id 时补一个)。
 * 三者都没有(没有标签的裸用)手柄就没有可访问名称,须自己给 `aria-label`。
 */
export const FieldSlider = /* @__PURE__ */ withFormFieldDefaultSpan(function FieldSlider({ value, onChange, min = 0, max = 100, step, disabled, formatter: formatterProp, unit, marks, withInput, className, testId, ref: handle, ...rest }: FieldSliderProps) {
  const field = useFieldContext();
  const wired = useAntdFieldProps(rest);
  const ref = useFieldFocusHandle<HTMLDivElement>(handle);
  useHandleAria(ref, wired["aria-describedby"], wired["aria-invalid"]);
  const formatter = valueTextOf(formatterProp, unit);
  const controlId = typeof rest.id === "string" ? rest.id : wired.id;
  const labelledBy = useSliderLabelId(ref, controlId, field?.labelId, rest["aria-label"]);
  return (
    <div ref={ref} className={`flex items-center gap-3 ${marks ? MARKS_INSET_CLASS : ""} ${className ?? ""}`} data-test-id={testId}>
      <Slider
        className="flex-1"
        min={min}
        max={max}
        step={step}
        marks={marks}
        disabled={disabled ? true : undefined}
        value={value}
        onChange={(next: number) => onChange?.(next)}
        tooltip={{ formatter: formatter ? (next) => (next === undefined ? null : formatter(next)) : undefined }}
        ariaLabelledByForHandle={labelledBy}
        ariaLabelForHandle={rest["aria-label"]}
        ariaValueTextFormatterForHandle={formatter}
        id={controlId}
      />
      <SliderNumberInput
        show={withInput}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={value}
        onChange={onChange}
        unit={unit}
        labelledBy={labelledBy}
        wired={wired}
        ariaLabel={rest["aria-label"]}
        testId={testId}
      />
    </div>
  );
}, 1);

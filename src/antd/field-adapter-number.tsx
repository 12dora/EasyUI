"use client";

/** `FieldInputNumber`:antd `InputNumber` 接入 `Field`(连线见 field-adapters.tsx),单独成文件,只用输入框的页面不加载它。 */

import { InputNumber } from "antd";
import type { InputNumberProps } from "antd/es/input-number";
import { createElement, type ComponentType } from "react";

import { inputAutoComplete } from "../autocomplete-default";
import { useFieldContext } from "../primitives/field-context";
import type { FieldInputNumberComponent } from "./field-adapter-types";
import { fieldControl } from "./field-adapters";
import { halfHeightRootClass, useHalfHeight } from "./field-half-height";
import { groupedProps, numberKindProps, type FieldNumberKind } from "./field-number-kind";
import { withFormFieldDefaultSpan } from "./form-field-traits";

/**
 * `FieldInputNumber` 的 `unit`:数字框后缀(antd `suffix`;`suffix` 也给时以 `suffix` 为准)。
 * `kind`:金额 / 数量 / 百分比预设(后缀、小数位、千分位、右对齐,见 `field-number-kind.ts`),单项仍可被显式 props 覆盖。
 * 在 Field 里一律铺满控件槽(antd 缺省 90px 宽):控件宽 = 字段跨度(缺省 1 列,带不带单位都一样),不在控件上写宽度类。
 * 半高 2xs:根节点带 `easy-size-2xs`,缺省不显示增减按钮(`controls={false}`)。
 */
function InputNumberWithUnit({ unit, suffix, className, rootClassName, controls, kind, currency, ...rest }: InputNumberProps & { unit?: string; kind?: FieldNumberKind; currency?: string }) {
  const fill = useFieldContext() !== null ? "w-full" : "";
  const half = useHalfHeight();
  const preset = numberKindProps(kind, { currency, unit });
  const precision = rest.precision ?? preset.precision;
  const own = {
    ...(preset.grouped ? groupedProps(precision) : {}),
    precision,
    ...rest,
    autoComplete: inputAutoComplete(rest.autoComplete, undefined),
    suffix: suffix ?? preset.suffix ?? unit,
  };
  // 半高档没有增减按钮(16px 的箭头点不中):宿主显式给 `controls` 时照给。
  const sized = { rootClassName: halfHeightRootClass(half, rootClassName), controls: controls ?? (half ? false : undefined) };
  return createElement(InputNumber as ComponentType<InputNumberProps>, { ...own, ...sized, className: [preset.className, className, fill].filter(Boolean).join(" ") || undefined });
}

export const FieldInputNumber = /* @__PURE__ */ withFormFieldDefaultSpan(fieldControl<FieldInputNumberComponent>(InputNumberWithUnit, "FieldInputNumber"), 1);

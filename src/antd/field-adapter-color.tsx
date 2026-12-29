"use client";

/**
 * `FieldColorPicker`:hex 字符串进出的颜色选择(antd `ColorPicker`),预设为主题色板;单独成文件,不用颜色的页面不加载它。
 *
 *   <FieldColorPicker value="#1F5EFF" onChange={setColor} />
 *
 * 面板展开期间进 Esc 层栈。
 */

import { ColorPicker, type ColorPickerProps } from "antd";
import type { ComponentType, Ref } from "react";

import { ACCENT_SWATCHES } from "../appearance/accents";
import type { UiLocale } from "../label-locale";
import { usePopupEscape } from "../primitives/use-popup-escape";
import { useDefaultLabels } from "../use-default-labels";
import type { PopupFieldProps } from "./field-adapter-time";
import { useAntdFieldProps } from "./field-adapters";
import { FIELD_COLOR_PICKER_LABEL_CATALOG, type FieldColorPickerLabels } from "./field-adapters-more-labels";
import { FocusHandleScope, type FieldFocusHandle } from "./field-focus-handle";
import { withFormFieldDefaultSpan } from "./form-field-traits";

export interface FieldColorPickerProps extends PopupFieldProps {
  /** hex 字符串(#RRGGBB);`null` / `""` 是受控的空(控件显示为空),不给才是非受控。 */
  value?: string | null;
  onChange?: (hex: string) => void;
  /** 焦点句柄(`form.focusField` / `scrollToField({ focus: true })` 聚焦到触发器)。 */
  ref?: Ref<FieldFocusHandle>;
  /** 显示色值文字;缺省显示。 */
  showText?: boolean;
  labels?: Partial<FieldColorPickerLabels>;
  locale?: UiLocale;
}

const ACCENT_PRESET_COLORS = Object.values(ACCENT_SWATCHES).map((swatch) => swatch.light);

/** 只取 #RRGGBB(带透明度的输入也去掉 alpha);与原值只差大小写时原样回写,不把宿主值弄脏。 */
export function hexOf(raw: string, previous: string | null | undefined): string {
  const hex = raw.slice(0, 7).toUpperCase();
  return previous && previous.toUpperCase() === hex ? previous : hex;
}

/** 空值给 antd 的 `null`(受控为空);antd 只把 `undefined` 当非受控,所以只在没传 `value` 时才省略。 */
function colorValueOf(value: string | null | undefined): string | null | undefined {
  return value === undefined ? undefined : value || null;
}

/** antd ColorPicker 运行时把其余属性落到触发器 div 上(含 id,供 Field 标签关联),类型声明没列出 id。 */
const ColorPickerTrigger = ColorPicker as ComponentType<ColorPickerProps & { id?: string }>;

/** 颜色选择:hex 进出,不带透明度,预设为 EasyUI 主题色板。缺省 1 列。 */
export const FieldColorPicker = /* @__PURE__ */ withFormFieldDefaultSpan(function FieldColorPicker({ value, onChange, showText = true, labels: own, locale, ref, ...rest }: FieldColorPickerProps) {
  const labels = useDefaultLabels(FIELD_COLOR_PICKER_LABEL_CATALOG, own, locale);
  const wired = useAntdFieldProps(rest);
  const opener = usePopupEscape(rest);
  return (
    <FocusHandleScope handle={ref}>
      <ColorPickerTrigger
        aria-label={rest["aria-label"]}
        className={rest.className}
        disabled={rest.disabled ? true : undefined}
        {...wired}
        id={typeof rest.id === "string" ? rest.id : wired.id}
        {...opener}
        format="hex"
        disabledAlpha
        showText={showText}
        presets={[{ label: labels.presets, colors: ACCENT_PRESET_COLORS }]}
        value={colorValueOf(value)}
        onChange={(color) => onChange?.(hexOf(color.toHexString(), value))}
      />
    </FocusHandleScope>
  );
}, 1);

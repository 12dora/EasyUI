"use client";

/**
 * `UrlField`:地址输入(回调 / Webhook / 入口 / OIDC / 基础地址、文档链接)。值是完整地址串。
 * 没在编辑(未聚焦)且有值时,控件里显示 `UrlText` 的来源 + 路径(放不下省略路径中段,最后一段保留);
 * 聚焦编辑时输入框显示完整原串。`actions`(如「发送测试」)排在控件**下方**一行,永不与输入框同排。
 * 校验留给宿主(`FormField rules`)。缺省跨度 full。
 * 显示态叠层与输入框同字号 / 行高 / 字体族(各尺寸档、粗细指针),聚焦切换时文字不跳;半高 2xs 时输入框带 `easy-size-2xs`(与 `FieldInput` 同盒)。
 *
 *   <FormField name="handover_url" label="交接回调地址">
 *     <UrlField actions={<Button size="sm">发送测试</Button>} />
 *   </FormField>
 */

import { Input } from "antd";
import type { ChangeEvent, FocusEventHandler, ReactNode, Ref } from "react";

import { useControlSize, type ControlSize } from "../control-size";
import { CONTROL_TEXT_INSET_CLASS } from "../control-class-tokens";
import { ANTD_CONTROL_FONT_FAMILY_CLASS, CONTROL_FONT_CLASS } from "../primitives/control-font";
import { useFieldContext } from "../primitives/field-context";
import { UrlControlFrame, urlInputAttrs, urlInputStyle, useUrlEditing } from "../primitives/url-input";
import type { UrlTextScheme } from "../primitives/url-text-model";
import { useAntdFieldProps, type AntdFieldOwnProps } from "./field-adapters";
import { useFieldFocusHandle, type FieldFocusHandle } from "./field-focus-handle";
import { HALF_HEIGHT_CLASS } from "./field-half-height";
import { withFormFieldDefaultSpan } from "./form-field-traits";

export interface UrlFieldProps extends Omit<AntdFieldOwnProps, "status"> {
  /** 完整地址串;`null` 视同空。 */
  value?: string | null;
  /** 收到的是字符串(不是事件)。 */
  onChange?: (value: string) => void;
  /** 尾随按钮(发送测试 / 打开…):排在控件下方一行。 */
  actions?: ReactNode;
  /** 显示态:与它同源时只显示路径。 */
  base?: string;
  /** 显示态的协议取舍,同 `UrlText`(缺省 `auto` 隐去 `https://`)。 */
  scheme?: UrlTextScheme;
  placeholder?: string;
  /** 缺省 `"off"`(不弹浏览器输入历史);显式值原样生效。 */
  autoComplete?: string;
  disabled?: boolean;
  /** 只读:无边框展示;聚焦时显示完整原值(键盘用户可看到、可选中复制)。 */
  readOnly?: boolean;
  maxLength?: number;
  status?: "" | "error" | "warning";
  onFocus?: FocusEventHandler<HTMLInputElement>;
  onBlur?: FocusEventHandler<HTMLInputElement>;
  /** 焦点句柄(`form.scrollToField(name, { focus: true })` 聚焦到输入框)。 */
  ref?: Ref<FieldFocusHandle>;
  className?: string;
  "aria-label"?: string;
}

/**
 * 只读是 antd 无边框变体(描边宽 0):文字起点比带描边的少 1px(`CONTROL_TEXT_INSET_CLASS` 减 1),叠层同样少 1px。
 * 类名必须是完整字面量,Tailwind 才扫得到。
 */
const BORDERLESS_INSET_CLASS: Readonly<Record<ControlSize, string>> = {
  "2xs": "px-1 pointer-coarse:px-[7px]",
  sm: "px-[7px]",
  md: "px-[11px]",
  lg: "px-[11px]",
};

/** 地址输入:显示态省略路径中段、编辑态显示原串;`actions` 在下方一行。缺省跨度 full。 */
export const UrlField = /* @__PURE__ */ withFormFieldDefaultSpan(function UrlField(props: UrlFieldProps) {
  const { value, onChange, actions, placeholder, disabled, readOnly, maxLength, ref, className, testId } = props;
  const wired = useAntdFieldProps({ ...props, status: props.status });
  const field = useFieldContext();
  const size = useControlSize(props.size ?? field?.size);
  const root = useFieldFocusHandle<HTMLDivElement>(ref);
  const { editing, onFocus, onBlur } = useUrlEditing(props, root);
  const text = value ?? "";
  const display = !editing && text !== "";
  return (
    <UrlControlFrame display={display} value={text} base={props.base} scheme={props.scheme} disabled={disabled} insetClass={readOnly ? BORDERLESS_INSET_CLASS[size] : CONTROL_TEXT_INSET_CLASS[size]} fontClass={`${CONTROL_FONT_CLASS[size]} ${ANTD_CONTROL_FONT_FAMILY_CLASS}`} actions={actions} testId={testId} className={className} rootRef={root}>
      <Input
        {...wired}
        id={typeof props.id === "string" ? props.id : wired.id}
        aria-label={props["aria-label"]}
        {...urlInputAttrs(display, text, props.autoComplete)}
        value={text}
        placeholder={placeholder}
        disabled={disabled}
        readOnly={readOnly}
        maxLength={maxLength}
        variant={readOnly ? "borderless" : undefined}
        className={size === "2xs" ? `w-full ${HALF_HEIGHT_CLASS}` : "w-full"}
        style={urlInputStyle(display)}
        onChange={(event: ChangeEvent<HTMLInputElement>) => onChange?.(event.target.value)}
        onFocus={onFocus}
        onBlur={onBlur}
      />
    </UrlControlFrame>
  );
}, "full");

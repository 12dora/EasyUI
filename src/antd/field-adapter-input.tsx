"use client";

/**
 * `FieldInput` / `FieldTextArea`:antd `Input` 接入 `Field`(连线见 field-adapters.tsx)。
 * 只引 antd `Input`:只用输入框的页面不加载日期 / 数字 / 下拉的实现。
 */

import { Input } from "antd";
import type { InputProps, TextAreaProps } from "antd/es/input";
import { createElement, type ComponentType } from "react";

import { inputAutoComplete } from "../autocomplete-default";
import { useFieldContext } from "../primitives/field-context";
import type { FieldComponent } from "./field-adapter-types";
import { fieldControl, withStatics } from "./field-adapters";
import { halfHeightRootClass, useHalfHeight, withHalfHeight } from "./field-half-height";
import { withFormFieldDefaultSpan } from "./form-field-traits";

/**
 * `FieldInput`:在 Field 里铺满控件槽(宽度由字段跨度决定,不在控件上写宽度类);缺省 1 列,长名称 / 长编号由宿主写 `span={2}`。
 * 尺寸解析为半高 2xs(`FieldStack` 里、或 Field `size="2xs"`)时根节点带 `easy-size-2xs`(见 field-half-height.ts)。
 * `readOnly`:无边框、正文色的只读展示(不是灰掉的禁用态),用于由上下文锁定 / 预填的值。
 * `autoComplete` 缺省 `"off"`(筛选栏等表单外的输入框也不弹浏览器历史;口径见 autocomplete-default.ts),显式值与密码框不动。
 */
function InputFill({ className, rootClassName, readOnly, variant, ...rest }: InputProps) {
  const fill = useFieldContext() !== null ? "w-full" : "";
  const half = useHalfHeight();
  const props: InputProps = {
    ...rest,
    autoComplete: inputAutoComplete(rest.autoComplete, rest.type),
    readOnly,
    variant: readOnly ? "borderless" : variant,
    rootClassName: halfHeightRootClass(half, rootClassName),
    className: [className, fill].filter(Boolean).join(" ") || undefined,
  };
  return createElement(Input as ComponentType<InputProps>, props);
}

/** 缺省随内容撑高的行数区间;`rows` 给了就作下限。 */
const TEXT_AREA_MIN_ROWS = 2;
const TEXT_AREA_MAX_ROWS = 8;

/** 没写 `autoSize` 时按 `rows`(缺省 2)到 `Math.max(rows, 8)` 行撑高;`autoSize={false}` 固定 `rows` 行;其余写法原样交给 antd(库内与测试用,不从 `./antd` 导出)。 */
export function textAreaSizing(rows: number | undefined, autoSize: TextAreaProps["autoSize"]): Pick<TextAreaProps, "rows" | "autoSize"> {
  const minRows = rows ?? TEXT_AREA_MIN_ROWS;
  if (autoSize !== undefined) return { rows: minRows, autoSize };
  // 首帧(测量前)与下限同高,撑高时不跳。
  return { rows: minRows, autoSize: { minRows, maxRows: Math.max(minRows, TEXT_AREA_MAX_ROWS) } };
}

/**
 * 多行文本预设(备注 / 事由 / 说明):缺省随内容撑高(2–8 行,`rows` 作下限),`autoSize={false}` 固定行数;
 * 给了 `maxLength` 缺省显示计数(计数在文本框右下角内,见 theme.css)。
 */
function TextAreaPreset({ rows, autoSize, maxLength, showCount, ...rest }: TextAreaProps) {
  const props: TextAreaProps = { ...rest, autoComplete: inputAutoComplete(rest.autoComplete, undefined), ...textAreaSizing(rows, autoSize), maxLength, showCount: showCount ?? maxLength !== undefined };
  return createElement(Input.TextArea as ComponentType<TextAreaProps>, props);
}

/** `FieldInput.Search` / `FieldInput.TextArea`:套上输入层默认值(ref 在 React 19 里随 props 透传)。 */
function withInputAutoComplete<P extends { autoComplete?: string; type?: string }>(Component: ComponentType<P>): ComponentType<P> {
  function InputAutoComplete(props: P) {
    return createElement(Component, { ...props, autoComplete: inputAutoComplete(props.autoComplete, props.type) } as P);
  }
  InputAutoComplete.displayName = Component.displayName ?? Component.name;
  return InputAutoComplete;
}

/**
 * 密码框(`FieldInput.Password`)同样接半高根类。`Search` 不做半高:它是输入框 + 搜索按钮的组合,按钮放不进 16px,
 * 半高区里按 small(24px)渲染;`TextArea` / `OTP` 同样不做半高。`Search` / `TextArea` 与 `FieldInput` 同样缺省 `autoComplete="off"`。
 */
const InputFillParts = /* @__PURE__ */ Object.assign(InputFill, {
  Password: /* @__PURE__ */ withHalfHeight(Input.Password as ComponentType<InputProps>),
  Search: /* @__PURE__ */ withInputAutoComplete(Input.Search),
  TextArea: /* @__PURE__ */ withInputAutoComplete(Input.TextArea),
});

export const FieldInput = /* @__PURE__ */ withFormFieldDefaultSpan(fieldControl<FieldComponent<typeof Input>>(/* @__PURE__ */ withStatics(InputFillParts, Input), "FieldInput"), 1);
export const FieldTextArea = /* @__PURE__ */ withFormFieldDefaultSpan(fieldControl<FieldComponent<typeof Input.TextArea>>(TextAreaPreset, "FieldTextArea"), "full");

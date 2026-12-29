"use client";

/** `FieldSelect`:antd `Select` 接入 `Field`(连线见 field-adapters.tsx;内核见 field-select.tsx)。 */

import { Select } from "antd";

import type { FieldSelectComponent } from "./field-adapter-types";
import { fieldControl, withStatics } from "./field-adapters";
import { FieldSelectCore } from "./field-select";
import { withFormFieldDefaultSpan } from "./form-field-traits";

/**
 * 缺省 1 列(不看选项:异步加载的选项会让宽度在加载前后跳档);选项文字确实长的由宿主写 `span={2}`。
 * 内核(`createAction` / `parentValue` / `readOnly` / 缺省占位)见 `field-select.tsx`。
 */
export const FieldSelect = /* @__PURE__ */ withFormFieldDefaultSpan(fieldControl<FieldSelectComponent>(/* @__PURE__ */ withStatics(FieldSelectCore, Select), "FieldSelect"), 1);

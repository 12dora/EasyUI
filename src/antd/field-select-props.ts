/**
 * `FieldSelect` 公开的 antd `Select` 属性清单(与 `EntityPicker` / `TreePicker` 一样是显式收口,不整体展开 `SelectProps`)。
 * 清单覆盖常见业务表单用法;`onChange`(带 `meta`)与 `size`(`ControlSize`)由 `FieldSelectComponent` 另行声明。
 * 清单之外的 antd 属性(`popupRender`、`dropdownStyle`、`variant`…):用 `withField(Select)`,它仍是原 antd `Select` 的类型。
 */

import type { Select } from "antd";
import type { BaseOptionType, DefaultOptionType } from "antd/es/select";

import type { AntdFieldOwnProps } from "./field-adapters";

type AntdSelectProps<V, O extends BaseOptionType | DefaultOptionType> = Parameters<typeof Select<V, O>>[0];

/** 支持的 antd `Select` 属性名(运行时也据此收口:清单之外的属性不会传给 antd);antd 里没有的名字在类型里被忽略。 */
export const FIELD_SELECT_ANTD_KEYS = [
  "options",
  "children",
  "fieldNames",
  "value",
  "defaultValue",
  "mode",
  "labelInValue",
  "placeholder",
  "disabled",
  "loading",
  "allowClear",
  "autoFocus",
  "showSearch",
  "searchValue",
  "onSearch",
  "filterOption",
  "optionFilterProp",
  "optionLabelProp",
  "autoClearSearchValue",
  "tokenSeparators",
  "notFoundContent",
  "maxTagCount",
  "maxTagPlaceholder",
  "maxCount",
  "virtual",
  "listHeight",
  "popupMatchSelectWidth",
  "placement",
  "getPopupContainer",
  "open",
  "defaultOpen",
  "onOpenChange",
  "onPopupScroll",
  "onSelect",
  "onDeselect",
  "onClear",
  "onFocus",
  "onBlur",
  "labelRender",
  "optionRender",
  "suffixIcon",
  "title",
  "className",
  "style",
  "id",
  "ref",
] as const;

export type FieldSelectAntdKey = (typeof FIELD_SELECT_ANTD_KEYS)[number];

/** 与 `Field` 接线的 aria / 状态属性(`FormField` / `Form.Item` 注入,宿主也可显式给)。 */
type FieldSelectWiringProps = Pick<AntdFieldOwnProps, "aria-describedby" | "aria-invalid" | "aria-required" | "status"> & {
  "aria-label"?: string;
  "aria-labelledby"?: string;
};

export type FieldSelectAntdProps<V, O extends BaseOptionType | DefaultOptionType> = Pick<AntdSelectProps<V, O>, Extract<keyof AntdSelectProps<V, O>, FieldSelectAntdKey>> & FieldSelectWiringProps;

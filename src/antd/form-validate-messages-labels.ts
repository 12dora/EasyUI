/**
 * antd `Form` 校验文案(`validateMessages`)的双语默认值(纯数据,只引类型,不拉 antd)。
 * `EasyAntdConfig` 按当前语言经 `ConfigProvider form.validateMessages` 下发;规则自带 `message` 时以规则为准。
 * `${label}` 等占位符由 antd 替换(`label` = FormField 的 `messageLabel` / 文字标签,都没有时为「此项」/ "This field")。
 * 注意:`ConfigProvider` 的 `form.validateMessages` 逐层合并,在 `EasyAntdProviderZh` 里再嵌 `ConfigProvider locale={enUS}`
 * 仍是中文校验文案;局部换语言请嵌对应的 `EasyAntdProviderEn` / `EasyAntdProviderZh`。
 */
import type { FormProps } from "antd";

import type { BilingualLabels } from "../label-locale";

export type FormValidateMessages = NonNullable<FormProps["validateMessages"]>;

// 普通字符串而非模板字符串:`${label}` 是 antd 的占位符语法。
const ZH_TYPE = "${label}格式不正确";
const EN_TYPE = "${label} is not a valid ${type}";

const zhCN = {
  default: "${label}校验未通过",
  // 对 Select / Switch / 日期同样通顺(「请输入级别」不通)。
  required: "${label}为必填项",
  enum: "${label}须为 ${enum} 之一",
  whitespace: "${label}不能为空白",
  date: { format: "${label}日期格式不正确", parse: "${label}无法识别为日期", invalid: "${label}日期无效" },
  types: {
    string: ZH_TYPE, method: ZH_TYPE, array: ZH_TYPE, object: ZH_TYPE, number: ZH_TYPE, date: ZH_TYPE, boolean: ZH_TYPE,
    integer: ZH_TYPE, float: ZH_TYPE, regexp: ZH_TYPE, email: ZH_TYPE, url: ZH_TYPE, hex: ZH_TYPE,
  },
  string: { len: "${label}须为 ${len} 个字符", min: "${label}至少 ${min} 个字符", max: "${label}最多 ${max} 个字符", range: "${label}须为 ${min}–${max} 个字符" },
  number: { len: "${label}须等于 ${len}", min: "${label}不能小于 ${min}", max: "${label}不能大于 ${max}", range: "${label}须在 ${min}–${max} 之间" },
  array: { len: "${label}须为 ${len} 项", min: "${label}至少 ${min} 项", max: "${label}最多 ${max} 项", range: "${label}须为 ${min}–${max} 项" },
  pattern: { mismatch: "${label}格式不正确" },
} satisfies FormValidateMessages;

const en = {
  default: "${label} is invalid",
  required: "${label} is required",
  enum: "${label} must be one of ${enum}",
  whitespace: "${label} cannot be blank",
  date: { format: "${label} has an invalid date format", parse: "${label} is not a date", invalid: "${label} is an invalid date" },
  types: {
    string: EN_TYPE, method: EN_TYPE, array: EN_TYPE, object: EN_TYPE, number: EN_TYPE, date: EN_TYPE, boolean: EN_TYPE,
    integer: EN_TYPE, float: EN_TYPE, regexp: EN_TYPE, email: EN_TYPE, url: EN_TYPE, hex: EN_TYPE,
  },
  string: {
    len: "${label} must be ${len} characters",
    min: "${label} must be at least ${min} characters",
    max: "${label} must be at most ${max} characters",
    range: "${label} must be ${min}–${max} characters",
  },
  number: { len: "${label} must equal ${len}", min: "${label} must be at least ${min}", max: "${label} must be at most ${max}", range: "${label} must be between ${min} and ${max}" },
  array: { len: "${label} must have ${len} items", min: "${label} must have at least ${min} items", max: "${label} must have at most ${max} items", range: "${label} must have ${min}–${max} items" },
  pattern: { mismatch: "${label} format is invalid" },
} satisfies FormValidateMessages;

export const FORM_VALIDATE_MESSAGES_CATALOG: BilingualLabels<FormValidateMessages> = { name: "formValidateMessages", "zh-CN": zhCN, en };

export interface FormFieldLabels {
  /** 字段标签不是文字(如带图标的 ReactNode)且没给 `messageLabel` 时,校验文案里 `${label}` 的替代。 */
  fallbackLabel: string;
}

export const FORM_FIELD_LABEL_CATALOG: BilingualLabels<FormFieldLabels> = {
  name: "formField",
  "zh-CN": { fallbackLabel: "此项" },
  en: { fallbackLabel: "This field" },
};

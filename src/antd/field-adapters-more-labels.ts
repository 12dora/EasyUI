/** FieldTagInput / FieldTimePicker / FieldColorPicker 的双语默认文案(纯数据,不拉 antd)。 */
import type { BilingualLabels } from "../label-locale";

export interface FieldTagInputLabels {
  /** 输入框占位。 */
  placeholder: string;
  /** 数量达到上限;`{max}` 换成上限。 */
  maxReached: string;
  /** 单个标签过长;`{maxLength}` 换成长度上限。 */
  tooLong: string;
}

export interface FieldTimePickerLabels {
  placeholder: string;
}

export interface FieldColorPickerLabels {
  /** 预设色板分组标题。 */
  presets: string;
}

export const FIELD_TAG_INPUT_LABEL_CATALOG: BilingualLabels<FieldTagInputLabels> = {
  name: "fieldTagInput",
  "zh-CN": { placeholder: "输入后按回车添加", maxReached: "最多 {max} 个", tooLong: "单个不超过 {maxLength} 字" },
  en: { placeholder: "Press Enter to add", maxReached: "Up to {max}", tooLong: "Up to {maxLength} characters each" },
};

export const FIELD_TIME_PICKER_LABEL_CATALOG: BilingualLabels<FieldTimePickerLabels> = {
  name: "fieldTimePicker",
  "zh-CN": { placeholder: "选择时间" },
  en: { placeholder: "Select time" },
};

export const FIELD_COLOR_PICKER_LABEL_CATALOG: BilingualLabels<FieldColorPickerLabels> = {
  name: "fieldColorPicker",
  "zh-CN": { presets: "主题色" },
  en: { presets: "Theme colors" },
};

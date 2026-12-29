/** FieldCascader / FieldMentions / FieldTimeRangePicker 的双语默认文案(纯数据,不拉 antd)。 */
import type { BilingualLabels } from "../label-locale";

export interface FieldCascaderLabels {
  placeholder: string;
}

export interface FieldMentionsLabels {
  placeholder: string;
}

export interface FieldTimeRangePickerLabels {
  start: string;
  end: string;
}

export const FIELD_CASCADER_LABEL_CATALOG: BilingualLabels<FieldCascaderLabels> = {
  name: "fieldCascader",
  "zh-CN": { placeholder: "请选择" },
  en: { placeholder: "Select" },
};

export const FIELD_MENTIONS_LABEL_CATALOG: BilingualLabels<FieldMentionsLabels> = {
  name: "fieldMentions",
  "zh-CN": { placeholder: "请输入" },
  en: { placeholder: "Enter text" },
};

export const FIELD_TIME_RANGE_PICKER_LABEL_CATALOG: BilingualLabels<FieldTimeRangePickerLabels> = {
  name: "fieldTimeRangePicker",
  "zh-CN": { start: "开始时间", end: "结束时间" },
  en: { start: "Start time", end: "End time" },
};

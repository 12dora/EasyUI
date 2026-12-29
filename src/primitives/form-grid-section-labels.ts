/**
 * FormSection 的双语默认文案(纯数据,服务端也可 import)。宿主可用 `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface FormSectionLabels {
  /** `collapsible` 且未给 `title` 时的分组标题。 */
  advanced?: string;
}

const zhCN = { advanced: "高级设置" } satisfies Required<FormSectionLabels>;
const en = { advanced: "Advanced" } satisfies Required<FormSectionLabels>;

export const FORM_SECTION_LABEL_CATALOG: BilingualLabels<Required<FormSectionLabels>> = { name: "formSection", "zh-CN": zhCN, en };

/** FieldAutoComplete 的双语默认文案(纯数据,不拉 antd)。 */
import type { BilingualLabels } from "../label-locale";

export interface FieldAutoCompleteLabels {
  /** 建议加载中(防抖中 / 请求中)。 */
  loading: string;
  /** 有输入但没有建议。 */
  empty: string;
  /** 建议加载失败(不影响自由输入)。 */
  failed: string;
}

export const FIELD_AUTO_COMPLETE_LABEL_CATALOG: BilingualLabels<FieldAutoCompleteLabels> = {
  name: "fieldAutoComplete",
  "zh-CN": { loading: "正在加载", empty: "无建议", failed: "建议加载失败" },
  en: { loading: "Loading", empty: "No suggestions", failed: "Failed to load suggestions" },
};

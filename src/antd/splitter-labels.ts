/** Splitter 的双语默认文案(纯数据,不拉 antd)。 */
import type { BilingualLabels } from "../label-locale";

export interface SplitterLabels {
  /** 分隔条的可访问名称。 */
  resize: string;
}

export const SPLITTER_LABEL_CATALOG: BilingualLabels<SplitterLabels> = {
  name: "splitter",
  "zh-CN": { resize: "调整面板大小" },
  en: { resize: "Resize panels" },
};

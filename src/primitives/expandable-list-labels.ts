/**
 * ExpandableList 的双语默认文案(纯数据,服务端也可 import)。宿主可用 `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface ExpandableListLabels {
  /** 展开按钮文案,如「查看全部 12 项」。 */
  expand: (total: number, hidden: number) => string;
  /** 收起按钮文案。 */
  collapse: string;
}

const zhCN = {
  expand: (total: number) => `查看全部 ${total} 项`,
  collapse: "收起",
} satisfies ExpandableListLabels;

const en = {
  expand: (total: number) => `Show all ${total}`,
  collapse: "Collapse",
} satisfies ExpandableListLabels;

export const EXPANDABLE_LIST_LABEL_CATALOG: BilingualLabels<ExpandableListLabels> = {
  name: "expandableList",
  "zh-CN": zhCN,
  en,
};

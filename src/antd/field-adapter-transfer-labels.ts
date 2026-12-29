/** FieldTransfer 的双语默认文案(纯数据,不拉 antd)。 */
import type { BilingualLabels } from "../label-locale";

export interface FieldTransferLabels {
  /** 左侧(待选)标题。 */
  sourceTitle: string;
  /** 右侧(已选)标题。 */
  targetTitle: string;
  /** 搜索框占位。 */
  searchPlaceholder: string;
  /** 列表为空 / 搜索无结果。 */
  empty: string;
}

export const FIELD_TRANSFER_LABEL_CATALOG: BilingualLabels<FieldTransferLabels> = {
  name: "fieldTransfer",
  "zh-CN": { sourceTitle: "待选", targetTitle: "已选", searchPlaceholder: "搜索名称、拼音或编码", empty: "暂无数据" },
  en: { sourceTitle: "Available", targetTitle: "Selected", searchPlaceholder: "Search name or code", empty: "No data" },
};

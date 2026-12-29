/**
 * `entityColumn` 的双语默认文案(纯数据, 只引类型, 不拉 antd)。
 * 占位符是通用的「搜索」; 业务对象明确时宿主应覆盖(如「搜索客户名称、简称或拼音」)。
 */
import type { BilingualLabels } from "../label-locale";

/** 表头实体筛选与手机工具条共用的文案。 */
export interface EntityColumnLabels {
  /** 选择器占位 / 读屏名(搜索)。 */
  placeholder: string;
  /** 清除按钮(重置)。 */
  reset: string;
  /** 表头图标的读屏名(筛选)。 */
  filter: string;
}

const zhCN = { placeholder: "搜索", reset: "重置", filter: "筛选" } satisfies EntityColumnLabels;
const en = { placeholder: "Search", reset: "Reset", filter: "Filter" } satisfies EntityColumnLabels;

export const ENTITY_COLUMN_LABEL_CATALOG: BilingualLabels<EntityColumnLabels> = { name: "entityColumn", "zh-CN": zhCN, en };

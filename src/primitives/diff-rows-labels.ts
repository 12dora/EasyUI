/**
 * DiffRows 的双语默认文案(纯数据, 服务端也可 import)。
 */
import type { BilingualLabels } from "../label-locale";

export interface DiffRowsLabels {
  /** 原值的读屏前缀。 */
  before: string;
  /** 新值的读屏前缀。 */
  after: string;
  /** 未变更行的读屏说明。 */
  unchanged: string;
  /** `hideUnchanged` 且没有任何变更时的空行。 */
  noChanges: string;
}

const zhCN: DiffRowsLabels = { before: "原值", after: "新值", unchanged: "未变更", noChanges: "无变更" };
const en: DiffRowsLabels = { before: "Before", after: "After", unchanged: "Unchanged", noChanges: "No changes" };

export const DIFF_ROWS_LABEL_CATALOG: BilingualLabels<DiffRowsLabels> = { name: "diffRows", "zh-CN": zhCN, en };

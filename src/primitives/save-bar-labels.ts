/**
 * SaveBar 的双语默认文案(纯数据,服务端也可 import)。宿主可用 `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface SaveBarLabels {
  /** 改动计数,如「3 项改动」/ "3 changes"。 */
  changes: (count: number) => string;
  discard: string;
  save: string;
  /** 保存栏区域的无障碍名称(`role="region"` 的 aria-label)。 */
  region: string;
}

const zhCN = {
  changes: (count) => `${count} 项改动`,
  discard: "放弃",
  save: "保存",
  region: "未保存的更改",
} satisfies SaveBarLabels;

const en = {
  changes: (count) => (count === 1 ? "1 change" : `${count} changes`),
  discard: "Discard",
  save: "Save",
  region: "Unsaved changes",
} satisfies SaveBarLabels;

export const SAVE_BAR_LABEL_CATALOG: BilingualLabels<SaveBarLabels> = { name: "saveBar", "zh-CN": zhCN, en };

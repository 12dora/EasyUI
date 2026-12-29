/**
 * ToggleGrid 的双语默认文案(纯数据,服务端也可 import)。宿主可用 `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface ToggleGridLabels {
  /** 栅格的读屏名(宿主未给 `aria-label` 时)。 */
  group: string;
}

const zhCN = { group: "开关列表" } satisfies ToggleGridLabels;
const en = { group: "Toggles" } satisfies ToggleGridLabels;

export const TOGGLE_GRID_LABEL_CATALOG: BilingualLabels<ToggleGridLabels> = { name: "toggleGrid", "zh-CN": zhCN, en };

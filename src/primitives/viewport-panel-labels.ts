/**
 * ViewportPanel 的双语默认文案(纯数据, 服务端也可 import)。
 */
import type { BilingualLabels } from "../label-locale";

export interface ViewportPanelLabels {
  /** 拖柄按钮的读屏名 / 悬停提示(方向键另由 `aria-keyshortcuts` 声明)。 */
  grip: string;
}

const zhCN = {
  grip: "移动面板",
} satisfies ViewportPanelLabels;

const en = {
  grip: "Move panel",
} satisfies ViewportPanelLabels;

export const VIEWPORT_PANEL_LABEL_CATALOG: BilingualLabels<ViewportPanelLabels> = { name: "viewportPanel", "zh-CN": zhCN, en };

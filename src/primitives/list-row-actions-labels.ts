/**
 * 列表行操作列的双语默认文案(纯数据, 服务端也可 import)。
 * 操作格分包加载失败(部署后旧分包 404、WebView 断网)时占位格里的重试按钮:`retry` 为按钮文字,`failed` 为读屏名称 / 悬停提示。
 */
import type { BilingualLabels } from "../label-locale";

export interface ListRowActionsLabels {
  retry: string;
  failed: string;
}

const zhCN = { retry: "重试", failed: "操作加载失败，点击重试" } satisfies ListRowActionsLabels;
const en = { retry: "Retry", failed: "Actions failed to load. Retry" } satisfies ListRowActionsLabels;

export const LIST_ROW_ACTIONS_LABEL_CATALOG: BilingualLabels<ListRowActionsLabels> = { name: "listRowActions", "zh-CN": zhCN, en };

/**
 * RecordNavigator(逐条导航条)的双语默认文案(纯数据,服务端也可 import)。宿主可用 `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface RecordNavigatorLabels {
  /** 上一条按钮。 */
  prev: string;
  /** 下一条按钮。 */
  next: string;
  /** 返回动作(`onReturn`)的按钮文字。 */
  back: string;
  /** 导航条区域的无障碍名称(`nav` 的 aria-label)。 */
  region: string;
  /** 收起按钮(第 1 行最右的图标按钮,停靠到视口右边缘)的 aria-label / 悬停提示。 */
  collapse: string;
  /** 停靠标签(收起后贴在视口右边缘)的 aria-label / 悬停提示。 */
  expand: string;
}

const zhCN = {
  prev: "上一条",
  next: "下一条",
  back: "返回列表",
  region: "逐条浏览",
  collapse: "收起",
  expand: "展开上一条 / 下一条",
} satisfies RecordNavigatorLabels;

const en = {
  prev: "Previous",
  next: "Next",
  back: "Back to list",
  region: "Record navigation",
  collapse: "Hide",
  expand: "Show navigator",
} satisfies RecordNavigatorLabels;

export const RECORD_NAVIGATOR_LABEL_CATALOG: BilingualLabels<RecordNavigatorLabels> = { name: "recordNavigator", "zh-CN": zhCN, en };

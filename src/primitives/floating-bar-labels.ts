/**
 * FloatingBar(可收起悬浮条)的双语默认文案(纯数据,服务端也可 import)。宿主可用 `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface FloatingBarLabels {
  /** 收起按钮(停靠到视口右边缘)的 aria-label / 悬停提示。 */
  collapse: string;
  /** 停靠标签(收起后贴在视口右边缘)的缺省 aria-label / 悬停提示。 */
  expand: string;
}

const zhCN = {
  collapse: "收起",
  expand: "展开悬浮条",
} satisfies FloatingBarLabels;

const en = {
  collapse: "Hide",
  expand: "Show bar",
} satisfies FloatingBarLabels;

export const FLOATING_BAR_LABEL_CATALOG: BilingualLabels<FloatingBarLabels> = {
  name: "floatingBar",
  "zh-CN": zhCN,
  en,
};

/** BackToTop / FloatAction / GuideTour 的双语默认文案(纯数据,不拉 antd)。 */
import type { BilingualLabels } from "../label-locale";

export interface BackToTopLabels {
  backToTop: string;
}

export interface FloatActionLabels {
  /** 多项按钮组主按钮的可访问名称。 */
  actions: string;
}

export interface GuideTourLabels {
  prev: string;
  next: string;
  finish: string;
  skip: string;
  /** 「不再显示」菜单触发钮(仅宿主传了 `snooze` 时出现)。 */
  snooze: string;
}

export const BACK_TO_TOP_LABEL_CATALOG: BilingualLabels<BackToTopLabels> = {
  name: "backToTop",
  "zh-CN": { backToTop: "回到顶部" },
  en: { backToTop: "Back to top" },
};

export const FLOAT_ACTION_LABEL_CATALOG: BilingualLabels<FloatActionLabels> = {
  name: "floatAction",
  "zh-CN": { actions: "更多操作" },
  en: { actions: "More actions" },
};

export const GUIDE_TOUR_LABEL_CATALOG: BilingualLabels<GuideTourLabels> = {
  name: "guideTour",
  "zh-CN": { prev: "上一步", next: "下一步", finish: "完成", skip: "跳过", snooze: "不再显示" },
  en: { prev: "Previous", next: "Next", finish: "Done", skip: "Skip", snooze: "Do not show again" },
};

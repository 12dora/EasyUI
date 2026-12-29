/** BottomTabBar 的双语默认文案(纯数据,服务端也可 import)。 */
import type { BilingualLabels } from "../label-locale";

/** 底部导航的本地化文案。 */
export interface BottomTabBarLabels {
  /** `<nav>` 地标的 aria-label。 */
  navLabel: string;
}

const zhCN = { navLabel: "底部导航" } satisfies BottomTabBarLabels;

const en = { navLabel: "Bottom navigation" } satisfies BottomTabBarLabels;

export const BOTTOM_TAB_BAR_LABEL_CATALOG: BilingualLabels<BottomTabBarLabels> = { name: "bottomTabBar", "zh-CN": zhCN, en };

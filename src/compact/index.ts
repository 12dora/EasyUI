/**
 * 紧凑移动外壳入口 — 手机 H5 / WebView 用的窄工作区外框与底部导航。
 *
 *   import { CompactAppFrame, BottomTabBar } from "@easy-enterprise/ui/compact";
 *
 * 不进根入口;本目录只按相对路径引用库内模块,不 import `next/*`、antd、dayjs、tiptap。
 * 身份门(`EnterpriseShellGate`)与 antd Provider 由宿主在外面套。说明文档:docs/COMPACT.md。
 */

export {
  CompactAppFrame,
  COMPACT_CHROME_BOTTOM_VAR,
  type CompactAppFrameProps,
  type CompactAppFrameMaxWidth,
} from "./compact-app-frame";
export { BottomTabBar, type BottomTabBarProps, type BottomTabItem } from "./bottom-tab-bar";
export { BOTTOM_TAB_BAR_LABEL_CATALOG, type BottomTabBarLabels } from "./bottom-tab-bar-labels";

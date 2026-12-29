/**
 * AppShell 外壳的双语默认文案(纯数据, 服务端也可 import)。
 * 与 `createEnterpriseLabelCatalog` 的 `navigation` 段同词; 可选的 `loading` 两种语言都给齐。
 */
import type { BilingualLabels } from "../label-locale";
import type { AppShellLabels } from "./AppShell";

const zhCN = {
  navLabel: "主导航",
  menu: "菜单",
  close: "关闭",
  backToMain: "返回主菜单",
  collapseSidebar: "收起侧栏",
  expandSidebar: "展开侧栏",
  loading: "正在加载",
} satisfies Required<AppShellLabels>;

const en = {
  navLabel: "Main navigation",
  menu: "Menu",
  close: "Close",
  backToMain: "Back to main menu",
  collapseSidebar: "Collapse sidebar",
  expandSidebar: "Expand sidebar",
  loading: "Loading",
} satisfies Required<AppShellLabels>;

export const APP_SHELL_LABEL_CATALOG: BilingualLabels<AppShellLabels> = { name: "appShell", "zh-CN": zhCN, en };

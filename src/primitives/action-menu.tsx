"use client";

/**
 * 动作菜单家族的公开入口:ActionMenu(图标「更多」)、MenuButton(文字按钮 + 箭头)、SplitButton(主动作 + 下拉)。
 * 实现拆在 action-menu-core / -item / -buttons / -hooks / -keys 里,宿主只从这里(或包根)导入。
 */
export {
  ActionMenu,
  hasMenuItems,
  type ActionMenuProps,
  type ActionMenuTriggerArgs,
  type ActionMenuTriggerProps,
} from "./action-menu-core";
export type { ActionMenuItem } from "./action-menu-item";
export { ACTION_MENU_LABEL_CATALOG, type ActionMenuLabels } from "./action-menu-labels";
export { MenuButton, SplitButton, type MenuButtonProps, type SplitButtonProps } from "./action-menu-buttons";

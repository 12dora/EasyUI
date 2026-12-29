/** 菜单与锚定浮层(ActionMenu / MenuButton / SplitButton、Portal、AnchoredPopover)的公开导出。 */
export {
  ActionMenu,
  MenuButton,
  SplitButton,
  hasMenuItems,
  ACTION_MENU_LABEL_CATALOG,
  type ActionMenuItem,
  type ActionMenuLabels,
  type ActionMenuProps,
  type ActionMenuTriggerArgs,
  type ActionMenuTriggerProps,
  type MenuButtonProps,
  type SplitButtonProps,
} from "./action-menu";
export { Portal, PortalContainerProvider, type PortalProps, type PortalContainer, type PortalContainerProviderProps } from "./portal";
export { AnchoredPopover, type AnchoredPopoverProps } from "./anchored-popover";
export { LAYER_Z, LAYER_Z_CLASS } from "./layer-tiers";
export { computeAnchoredPosition, type AnchoredPosition, type AnchorRect, type PopoverPlacement } from "./anchored-position";

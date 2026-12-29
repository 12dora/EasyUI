"use client";

import type { ReactNode } from "react";

import { Icon } from "../icons/icon";
import { useGuardDecider } from "../permission/permission";
import type { AllowedAction, DeniedDisplay, GuardDecision, PermissionRule } from "../permission/permission-core";
import { ActionMenu, hasMenuItems, type ActionMenuProps, type ActionMenuTriggerArgs } from "./action-menu-core";
import type { RouterLinkBehavior } from "../router/router";
import { useDefaultLabels } from "../use-default-labels";
import { ACTION_MENU_LABEL_CATALOG } from "./action-menu-labels";
import { Button, type ButtonProps, type ButtonSize } from "./button";

export interface MenuButtonProps extends Omit<ActionMenuProps, "renderTrigger"> {
  /** 按钮文案(右侧自动带下拉箭头)。 */
  children: ReactNode;
  disabled?: boolean;
  /** 菜单动作进行中:按钮转圈、不可再点(同 Button `busy`);始终是同一个触发元素,焦点不丢。 */
  busy?: boolean;
}

/** 文字按钮 + 下拉箭头 + ActionMenu。默认 `outline` / `md`(可传 `secondary` 等任意 Button 变体),菜单左对齐向下展开。 */
export function MenuButton({ children, disabled, busy, variant = "outline", size = "md", placement = "bottom-start", className, testId, ...menu }: MenuButtonProps) {
  const renderTrigger = ({ ref, props }: ActionMenuTriggerArgs) => (
    <Button ref={ref} type="button" variant={variant} size={size} disabled={disabled} busy={busy} className={className} testId={testId} {...props}>
      {children}
      <Icon glyph="chevronDown" size={14} />
    </Button>
  );
  return <ActionMenu {...menu} placement={placement} testId={testId} renderTrigger={renderTrigger} />;
}

type SplitVariant = "primary" | "secondary" | "outline";

export interface SplitButtonProps extends Omit<ActionMenuProps, "renderTrigger" | "variant">, RouterLinkBehavior {
  /** 主动作文案。 */
  children: ReactNode;
  onClick?: ButtonProps["onClick"];
  /**
   * 主动作为导航时给地址:主动作渲染为链接(同 Button `href`,可带 `target` / `rel` / `replace` / `prefetch` / `scroll`),
   * 下拉半边仍是独立按钮。禁用 / 加载时链接不导航。
   */
  href?: string;
  /** 外观(两半一致),默认 `primary`;`secondary` 为链接档浅底(同 Button)。 */
  variant?: SplitVariant;
  disabled?: boolean;
  /** 主动作进行中(同 Button `busy`)。 */
  busy?: boolean;
  /** 主动作被阻断的原因(同 Button.blockedReason)。 */
  blockedReason?: string;
  /** 主动作的客户端权限码规则;无权限且无原因 → 只剩下拉半边。 */
  permission?: PermissionRule;
  /** 主动作的服务端 allowed_actions 项(同 GuardedButton);`null` → 主动作隐藏。 */
  action?: AllowedAction | null;
  denied?: DeniedDisplay;
  /**
   * 下拉半边的可见文案(如「批量操作」)。给了 → 下拉半边是「文案 + 箭头」;不给 → 只有箭头,
   * 无障碍名称为 `labels.more`(「更多操作」)。主动作不显示时下拉半边总是带文案(缺省 `labels.more`)。
   */
  menuLabel?: string;
  /** 下拉半边(及其菜单 `-menu`)的 testId,缺省 `${testId}-more`。 */
  menuTestId?: string;
}

/** 相邻边去圆角,右半边 `-ml-px` 压住左半边描边,读起来是一个控件;实心底时补一条浅分隔线。 */
const PRIMARY_ATTACHED = "rounded-r-none";
const TOGGLE_ATTACHED: Record<SplitVariant, string> = {
  primary: "-ml-px rounded-l-none border-l-paper/30",
  // 浅底无描边:补一条链接色淡分隔线。
  secondary: "-ml-px rounded-l-none border-l-secondary-ink/20",
  outline: "-ml-px rounded-l-none",
};

interface PrimaryHalfProps {
  props: SplitButtonProps;
  decision: GuardDecision;
  variant: SplitVariant;
  size: ButtonSize;
  attached: boolean;
}

/** 主动作的展示与 GuardedButton 一致;`text` 态在拆分按钮里没有位置,与隐藏同样处理。 */
function primaryVisible(decision: GuardDecision): boolean {
  return decision.state === "enabled" || decision.state === "disabled";
}

function PrimaryHalf({ props, decision, variant, size, attached }: PrimaryHalfProps) {
  const blockedReason = decision.state === "disabled" ? (decision.reason ?? undefined) : props.blockedReason;
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={props.disabled || (decision.state === "disabled" && !decision.reason)}
      busy={props.busy}
      blockedReason={blockedReason}
      className={attached ? PRIMARY_ATTACHED : undefined}
      onClick={props.onClick}
      href={props.href}
      target={props.target}
      rel={props.rel}
      replace={props.replace}
      prefetch={props.prefetch}
      scroll={props.scroll}
      data-part="split-button-primary"
      testId={props.testId}
    >
      {props.children}
    </Button>
  );
}

/** 贴着主动作的下拉半边:没有 `menuLabel` → 图标按钮(读屏名 `labels.more`);有 → 「文案 + 箭头」。 */
function toggleRenderer(variant: SplitVariant, size: ButtonSize, menuLabel: string | undefined, menuTestId: string | undefined) {
  return function renderToggle({ ref, props: trigger, label }: ActionMenuTriggerArgs) {
    const shape: { iconOnly: true; "aria-label": string } | { iconOnly?: false } = menuLabel ? {} : { iconOnly: true, "aria-label": label };
    return (
      <Button
        ref={ref}
        type="button"
        {...shape}
        variant={variant}
        size={size}
        className={TOGGLE_ATTACHED[variant]}
        data-part="split-button-toggle"
        testId={menuTestId}
        {...trigger}
      >
        {menuLabel}
        <Icon glyph="chevronDown" size={14} />
      </Button>
    );
  };
}

/**
 * 拆分按钮:主动作 + 贴着它的下拉半边(ActionMenu)。两半同一 `size`、同一 `variant`(一行一个尺寸)。
 * 适合「主动作 + 批量菜单」:`menuLabel` 给下拉半边可见文案。
 * 主动作隐藏(`action={null}` / 无权限)时渲染为带文案的菜单按钮;菜单项全部缺失时只渲染主动作。
 */
export function SplitButton(props: SplitButtonProps) {
  const { menuLabel, menuTestId, testId, items, ...menu } = props;
  const decide = useGuardDecider();
  const decision = decide({ rule: props.permission, action: props.action, denied: props.denied });
  const labels = useDefaultLabels(ACTION_MENU_LABEL_CATALOG, props.labels, props.locale);
  const toggleTestId = menuTestId ?? (testId ? `${testId}-more` : undefined);
  if (!primaryVisible(decision)) {
    // 主动作不在:就是一个普通 MenuButton,沿用它的缺省(outline / bottom-start),宿主显式传的 variant / placement 照用。
    return (
      <MenuButton {...splitMenuProps(menu)} items={items} variant={props.variant} size={props.size} placement={props.placement} testId={toggleTestId}>
        {menuLabel ?? labels.more}
      </MenuButton>
    );
  }
  const { variant = "primary", size = "md", placement = "bottom-end" } = props;
  const showMenu = hasMenuItems(items, decide);
  return (
    <div className="inline-flex items-stretch" data-part="split-button">
      <PrimaryHalf props={props} decision={decision} variant={variant} size={size} attached={showMenu} />
      <ActionMenu
        {...splitMenuProps(menu)}
        items={items}
        placement={placement}
        testId={toggleTestId}
        renderTrigger={toggleRenderer(variant, size, menuLabel, toggleTestId)}
      />
    </div>
  );
}

/** 只把菜单相关的属性交给 ActionMenu(主动作的权限 / 回调不下传)。 */
function splitMenuProps(rest: Omit<SplitButtonProps, "menuLabel" | "menuTestId" | "testId" | "items">): Omit<ActionMenuProps, "items" | "renderTrigger"> {
  const { labels, locale, open, onOpenChange, menuClassName, container } = rest;
  return { labels, locale, open, onOpenChange, menuClassName, container };
}

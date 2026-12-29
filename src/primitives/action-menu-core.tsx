"use client";

import { useCallback, useId, useRef, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";

import type { UiLocale } from "../label-locale";
import { useGuardDecider, type GuardRequest } from "../permission/permission";
import type { GuardDecision } from "../permission/permission-core";
import { useDefaultLabels } from "../use-default-labels";
import { Icon } from "../icons/icon";
import { ActionMenuItemView, type ActionMenuItem } from "./action-menu-item";
import { ACTION_MENU_LABEL_CATALOG, type ActionMenuLabels } from "./action-menu-labels";
import { useControllableOpen, useInitialItemFocus, useMenuKeyboard, type InitialFocus } from "./action-menu-hooks";
import { AnchoredPopover } from "./anchored-popover";
import type { PopoverPlacement } from "./anchored-position";
import { Button, type ButtonProps, type ButtonSize } from "./button";
import type { PortalContainer } from "./portal";

/** 交给 `renderTrigger` 铺到触发元素上的属性(ARIA + 开合 + 键盘)。 */
export interface ActionMenuTriggerProps {
  id: string;
  "aria-haspopup": "menu";
  "aria-expanded": boolean;
  "aria-controls": string | undefined;
  onClick: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

export interface ActionMenuTriggerArgs {
  /** 必须挂到触发元素上:菜单按它定位、关闭后焦点还给它。 */
  ref: (node: HTMLElement | null) => void;
  open: boolean;
  props: ActionMenuTriggerProps;
  /** 已解析的默认无障碍名称(`labels.more`)。 */
  label: string;
}

export interface ActionMenuProps {
  items: readonly ActionMenuItem[];
  /** 逃生口:自绘触发器;不给时是一枚只有「⋯」图标的 ghost 按钮。 */
  renderTrigger?: (args: ActionMenuTriggerArgs) => ReactNode;
  /** 文案覆盖;缺省按 `locale` → UiLocaleProvider → 中文取内置目录。 */
  labels?: Partial<ActionMenuLabels>;
  locale?: UiLocale;
  /** 菜单相对触发器的首选位置,默认 `bottom-end`(行尾「更多」向左展开)。 */
  placement?: PopoverPlacement;
  /** 默认触发器的尺寸,默认 `sm`。 */
  size?: ButtonSize;
  /** 默认触发器的外观,默认 `ghost`。 */
  variant?: ButtonProps["variant"];
  /** 受控开合;不给则组件自管。 */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** 默认触发器的附加类。 */
  className?: string;
  /** 菜单面板的附加类(如 `min-w-56`)。 */
  menuClassName?: string;
  /** 浮层挂载目标,默认 PortalContainerProvider → body。 */
  container?: PortalContainer;
  /** 触发器 `testId`;菜单为 `${testId}-menu`,未自带 testId 的项为 `${testId}-item-${key}`。 */
  testId?: string;
}

const MENU_CLASS =
  "min-w-40 max-w-[calc(100vw-1rem)] rounded-[var(--radius-control)] border border-ink/10 bg-paper py-1 outline-none";

/** 只有图标的触发器:三个圆点(图标集暂无省略号字形)。 */

interface DefaultTriggerProps {
  args: ActionMenuTriggerArgs;
  size: ButtonSize;
  variant: ButtonProps["variant"];
  className?: string;
  testId?: string;
}

function DefaultTrigger({ args, size, variant, className, testId }: DefaultTriggerProps) {
  const { ref, props, label } = args;
  return (
    <Button ref={ref} type="button" iconOnly aria-label={label} size={size} variant={variant} className={className} testId={testId} {...props}>
      <Icon glyph="ellipsis" size={16} />
    </Button>
  );
}

/**
 * 菜单是否有东西可显示:空数组、或所有项都会被隐藏(allowed_actions 缺失的 key,或客户端权限码判否且无原因)时
 * 整枚触发器不渲染,不留一个打开是空的菜单。不传 `decide` 时只看 `action: null`。
 */
export function hasMenuItems(items: readonly ActionMenuItem[], decide?: (input: GuardRequest) => GuardDecision): boolean {
  if (!decide) return items.some((item) => item.action !== null);
  return items.some((item) => decide({ rule: item.permission, action: item.action, denied: item.denied }).state !== "hidden");
}

function itemTestId(item: ActionMenuItem, testId: string | undefined): string | undefined {
  if (item.testId) return item.testId;
  return testId ? `${testId}-item-${item.key}` : undefined;
}

/**
 * 动作菜单:触发器 + portal 到 body 的 `role="menu"` 面板(不被 `.easy-workspace`、表格滚动容器裁剪)。
 * 键盘:↑↓ / Home / End / 字母 typeahead,Esc 与点外面关闭,关闭后焦点回到触发器;
 * 每项按 GuardedButton 的权限语义置灰或隐藏,`href` 项走 RouterLink。
 */
export function ActionMenu({
  items,
  renderTrigger,
  labels,
  locale,
  placement = "bottom-end",
  size = "sm",
  variant = "ghost",
  open: openProp,
  onOpenChange,
  className,
  menuClassName = "",
  container,
  testId,
}: ActionMenuProps) {
  const { open, setOpen } = useControllableOpen(openProp, onOpenChange);
  const decide = useGuardDecider();
  const resolved = useDefaultLabels(ACTION_MENU_LABEL_CATALOG, labels, locale);
  const anchorRef = useRef<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const initialFocus = useRef<InitialFocus>("first");
  const triggerId = useId();
  const menuId = useId();
  const close = useCallback(() => setOpen(false), [setOpen]);
  const onMenuKeyDown = useMenuKeyboard({ menuRef, close });
  useInitialItemFocus(open, menuRef, initialFocus);

  const attachTrigger = useCallback((node: HTMLElement | null) => {
    anchorRef.current = node;
  }, []);

  function openWith(focus: InitialFocus) {
    initialFocus.current = focus;
    setOpen(true);
  }

  function onTriggerKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    openWith(event.key === "ArrowUp" ? "last" : "first");
  }

  function activate(item: ActionMenuItem, event: MouseEvent<HTMLElement>) {
    close();
    // 兼容约定:`onSelect` 永远无参;要事件的调用方(行动作)走 `onSelectEvent`。
    if (item.onSelectEvent) item.onSelectEvent(event);
    else item.onSelect?.();
  }

  if (!hasMenuItems(items, decide)) return null;

  const triggerArgs: ActionMenuTriggerArgs = {
    ref: attachTrigger,
    open,
    label: resolved.more,
    props: {
      id: triggerId,
      "aria-haspopup": "menu",
      "aria-expanded": open,
      "aria-controls": open ? menuId : undefined,
      onClick: () => (open ? close() : openWith("first")),
      onKeyDown: onTriggerKeyDown,
    },
  };

  return (
    <>
      {renderTrigger ? renderTrigger(triggerArgs) : <DefaultTrigger args={triggerArgs} size={size} variant={variant} className={className} testId={testId} />}
      <AnchoredPopover
        ref={menuRef}
        open={open}
        anchorRef={anchorRef}
        placement={placement}
        onDismiss={close}
        container={container}
        id={menuId}
        role="menu"
        aria-labelledby={triggerId}
        tabIndex={-1}
        onKeyDown={onMenuKeyDown}
        className={`${MENU_CLASS} ${menuClassName}`.trim()}
        testId={testId ? `${testId}-menu` : undefined}
      >
        {items.map((item) => (
          <ActionMenuItemView key={item.key} item={item} onActivate={activate} testId={itemTestId(item, testId)} />
        ))}
      </AnchoredPopover>
    </>
  );
}

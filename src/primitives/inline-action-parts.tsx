"use client";

import { useEffect, useRef, type FocusEvent, type KeyboardEvent, type MouseEvent } from "react";

import { useDefaultLabels } from "../use-default-labels";
import { ACTION_MENU_LABEL_CATALOG } from "./action-menu-labels";
import { Button } from "./button";
import { inlineActionButtonVariant } from "./button-label";
import { FEEDBACK_INK_ON_SOFT } from "./feedback-tone";
import type { InlineAction, OverflowHandoff } from "./inline-actions";

/**
 * 行内动作里「立刻可点」的两块:可见动作按钮与「⋯」入口(菜单到达前的活占位)。
 * 单独成模块:标题带动作槽的按需分包到达前(`card-header-actions-lazy.tsx`)就用它们画真按钮 ——
 * 加载期间的点击、`href`、禁用 / 进行中都照常生效,不会丢交互;测宽与溢出菜单仍在按需分包里。
 */

/** 可见的行内动作按钮(`xs`,变体按 `inlineActionButtonVariant`);`loading` → `busy`。 */
export function InlineActionButton({ item }: { item: InlineAction }) {
  return (
    <Button
      variant={inlineActionButtonVariant(item)}
      size="xs"
      href={item.href}
      target={item.target}
      rel={item.rel}
      onClick={item.onSelect}
      aria-label={item.ariaLabel}
      disabled={item.disabled}
      blockedReason={item.blockedReason}
      busy={item.loading}
      testId={item.testId}
    >
      {item.label}
    </Button>
  );
}

/** 「⋯」字形（同图标库的 ellipsis，16px、1.75 描边）：内联一份，不为一个字形静态引入整套图标表。 */
function EllipsisGlyph() {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" focusable="false" aria-hidden="true" className="inline-block shrink-0 align-[-0.125em]">
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
      <circle cx="5" cy="12" r="1" />
    </svg>
  );
}

/**
 * 菜单代码到达前(加载中 / 加载失败)的「⋯」入口:与真实触发器同一盒子(xs 图标按钮),揭示时版面不跳。
 * 它是活的:点击 / Enter / 空格 / ↑↓ 记下「要展开」,菜单到达后自动展开;失败态点击重新加载(`onRetry`),成功后同样展开。
 */
export function OverflowTrigger({
  testId,
  handoff,
  onRetry,
}: {
  testId?: string;
  handoff: OverflowHandoff;
  onRetry?: () => void;
}) {
  const labels = useDefaultLabels(ACTION_MENU_LABEL_CATALOG);
  const ref = useRef<HTMLButtonElement | HTMLAnchorElement>(null);
  // 激活后入口在「占位 / 失败」间换节点:焦点原在入口上时接力给新节点
  useEffect(() => {
    if (handoff.open && handoff.focus) ref.current?.focus();
  }, [handoff]);
  const activate = (button: HTMLElement) => {
    handoff.open = true;
    handoff.focus = document.activeElement === button;
    onRetry?.();
  };
  const onClick = (event: MouseEvent<HTMLButtonElement>) => activate(event.currentTarget);
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    activate(event.currentTarget);
  };
  const onFocus = () => {
    handoff.focus = true;
  };
  const onBlur = (event: FocusEvent<HTMLButtonElement>) => {
    if (event.relatedTarget) handoff.focus = false;
  };
  return (
    <Button
      ref={ref}
      type="button"
      iconOnly
      size="xs"
      variant="ghost"
      aria-label={labels.more}
      aria-haspopup="menu"
      className={onRetry ? FEEDBACK_INK_ON_SOFT.error.text : undefined}
      onClick={onClick}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      onBlur={onBlur}
      testId={testId}
      data-part={onRetry ? "header-actions-more-failed" : "header-actions-more-placeholder"}
    >
      <EllipsisGlyph />
    </Button>
  );
}


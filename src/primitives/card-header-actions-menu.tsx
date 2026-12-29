"use client";

import { useEffect, useRef, useState } from "react";

import { ActionMenu } from "./action-menu";
import type { ActionMenuItem } from "./action-menu-item";
import type { InlineAction, OverflowMenuProps } from "./inline-actions";

function toMenuItem(item: InlineAction): ActionMenuItem {
  return {
    key: item.key,
    label: item.label,
    // 行动作的 onSelect 收到点击事件(与露出的按钮一致),走菜单的 onSelectEvent;菜单通用的 onSelect 保持无参。
    onSelectEvent: item.onSelect,
    ariaLabel: item.ariaLabel,
    href: item.href,
    target: item.target,
    rel: item.rel,
    danger: item.danger,
    disabled: Boolean(item.disabled || item.loading),
    reason: item.blockedReason,
    testId: item.testId,
  };
}

/**
 * 标题带 / 列表行共用溢出菜单(按需加载,只在有动作收进「⋯」时才进模块图)。
 * 挂载时接过占位上的交接:加载期间点过则直接展开,否则占位持有焦点时把焦点交给真实触发器。
 */
export function HeaderOverflowMenu({ items, testId, handoff }: OverflowMenuProps) {
  const slot = useRef<HTMLSpanElement | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (handoff.open) setOpen(true);
    else if (handoff.focus) slot.current?.querySelector("button")?.focus();
    handoff.open = false;
    handoff.focus = false;
  }, [handoff]);
  // contents:不产生盒子,只用来找到真实触发器
  return (
    <span ref={slot} className="contents">
      <ActionMenu items={items.map(toMenuItem)} size="xs" variant="ghost" testId={testId} open={open} onOpenChange={setOpen} />
    </span>
  );
}

"use client";

import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useRef } from "react";

import { isMenuNavKey, navTargetIndex } from "../primitives/action-menu-keys";

/** 弹层形态:`menu` = 方向键漫游的菜单;`dialog` = 内含列表 / 按钮的非模态对话框(Tab 顺序走,条目自管焦点)。 */
export type TopbarPopupKind = "menu" | "dialog";

function menuItems(root: HTMLElement | null): HTMLElement[] {
  if (!root) return [];
  return Array.from(
    root.querySelectorAll<HTMLElement>(
      '[role="menuitem"], [role="menuitemradio"], button:not(:disabled), a[href]',
    ),
  );
}

/**
 * 顶栏弹层的焦点管理:打开时焦点落到第一个可聚焦项,关闭时还给触发器。
 * `menu` 额外接管 ↑ ↓ Home End 在菜单项间移动;`dialog` 不拦截任何方向键,焦点顺序完全交给 Tab。
 */
export function useTopbarMenuFocus(open: boolean, kind: TopbarPopupKind = "menu") {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      requestAnimationFrame(() => menuItems(menuRef.current)[0]?.focus());
      return;
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  function onMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!isMenuNavKey(event.key)) return;
    const items = menuItems(menuRef.current);
    if (!items.length) return;
    event.preventDefault();
    const current = items.indexOf(document.activeElement as HTMLElement);
    items[navTargetIndex(event.key, current, items.length)]?.focus();
  }

  return { triggerRef, menuRef, onKeyDown: kind === "menu" ? onMenuKeyDown : undefined };
}

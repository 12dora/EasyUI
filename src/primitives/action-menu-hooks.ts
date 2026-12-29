"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";

import { isMenuNavKey, isTypeaheadKey, navTargetIndex, typeaheadIndex } from "./action-menu-keys";
import { isImeKeyEvent } from "./ime";

/** typeahead 累积前缀的保留时长;与常见桌面菜单一致。 */
const TYPEAHEAD_RESET_MS = 500;

export type InitialFocus = "first" | "last";

export interface ControllableOpen {
  open: boolean;
  setOpen: (next: boolean) => void;
}

/** 受控(`open` + `onOpenChange`)与非受控两用。 */
export function useControllableOpen(open: boolean | undefined, onOpenChange?: (open: boolean) => void): ControllableOpen {
  const [inner, setInner] = useState(false);
  const isControlled = open !== undefined;
  const setOpen = useCallback(
    (next: boolean) => {
      if (!isControlled) setInner(next);
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange],
  );
  return { open: isControlled ? open : inner, setOpen };
}

/** 菜单内可聚焦的项(含置灰项);隐藏项根本不在 DOM 里。 */
export function menuItemsOf(menu: HTMLElement | null): HTMLElement[] {
  if (!menu) return [];
  return Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]'));
}

/** typeahead 文本:`data-text` → 标签部分的 DOM 文本(不含右侧 hint)。 */
function itemTextOf(element: HTMLElement): string {
  const label = element.querySelector<HTMLElement>('[data-part="menu-item-label"]') ?? element;
  return element.dataset.text || label.textContent || "";
}

/** 打开后把焦点放到第一 / 最后一项;没有可聚焦项时落在菜单容器上。 */
export function useInitialItemFocus(open: boolean, menuRef: RefObject<HTMLElement | null>, initial: RefObject<InitialFocus>): void {
  useEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    const items = menuItemsOf(menu);
    const target = initial.current === "last" ? items[items.length - 1] : items[0];
    (target ?? menu)?.focus();
  }, [open, menuRef, initial]);
}

interface MenuKeyboardOptions {
  menuRef: RefObject<HTMLElement | null>;
  close: () => void;
}

/** 聚焦并滚到可见:菜单限高内部滚动时,方向键 / typeahead 跳到的项不能停在滚动区外。 */
function focusIndex(items: HTMLElement[], index: number): void {
  const target = index >= 0 ? items[index] : undefined;
  if (!target) return;
  target.focus();
  target.scrollIntoView?.({ block: "nearest" });
}

/**
 * 菜单面板的键盘:↑↓ 循环、Home/End、字母 typeahead(忽略输入法按键)、空格选中(链接项原生不响应空格)、
 * Tab 关闭(焦点由锚定浮层还给触发器);Esc 由 `AnchoredPopover onDismiss` 经 `useEscapeCapture` 关闭。
 */
export function useMenuKeyboard({ menuRef, close }: MenuKeyboardOptions): (event: KeyboardEvent<HTMLElement>) => void {
  const typeahead = useRef({ query: "", at: 0 });

  return useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      const items = menuItemsOf(menuRef.current);
      const current = items.indexOf(document.activeElement as HTMLElement);
      // Esc 由锚定浮层的 onDismiss 经全库层栈处理;这里只管 Tab 离开。
      if (event.key === "Tab") {
        event.preventDefault();
        event.stopPropagation();
        close();
        return;
      }
      if (isMenuNavKey(event.key)) {
        event.preventDefault();
        focusIndex(items, navTargetIndex(event.key, current, items.length));
        return;
      }
      if (event.key === " ") {
        event.preventDefault();
        items[current]?.click();
        return;
      }
      // 输入法开着时的按键(Safari 带 keyCode 229 的字母)不是要找的首字母。
      if (!isTypeaheadKey(event) || isImeKeyEvent(event.nativeEvent)) return;
      const state = typeahead.current;
      const now = event.timeStamp;
      state.query = now - state.at > TYPEAHEAD_RESET_MS ? event.key : state.query + event.key;
      state.at = now;
      focusIndex(items, typeaheadIndex(items.map(itemTextOf), current, state.query));
    },
    [menuRef, close],
  );
}

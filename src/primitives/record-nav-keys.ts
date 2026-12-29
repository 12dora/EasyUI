"use client";

import { useEffect, useRef } from "react";

import { isImeKeyEvent } from "./ime";
import { showingModals } from "./modal-open-watch";
import { isTypingTarget } from "./typing-target";

/**
 * 逐条浏览的键盘:← 上一条、→ 下一条(`RecordNavigator` 默认接上;只要键盘不要导航条的页面可单独用)。
 *
 * 只在「方向键没有别的含义」时响应,其余情况一律放行:
 * - 带修饰键(Ctrl / Meta / Alt / Shift)、输入法组字中、事件已被别处 `preventDefault`;
 * - 焦点在 input / textarea / select / contenteditable,或在方向键自有语义的部件里(下拉、菜单、页签、滑块、树、网格……);
 * - 有模态层(库的 Dialog / SlideOver / antd Modal / Drawer)正显示,或有展开着的弹层(`aria-expanded="true"`、AnchoredPopover、antd 下拉)。
 * 对应方向没有处理函数(没有上一条 / 下一条)时不拦截按键,页面照常横向滚动。
 */
export interface RecordNavKeysOptions {
  /** 没有上一条时不给(或给 undefined)。 */
  onPrev?: () => void;
  /** 没有下一条时不给(或给 undefined)。 */
  onNext?: () => void;
  /** 缺省 true。 */
  enabled?: boolean;
}

/** 方向键在这些部件里有自己的含义。 */
const ARROW_ROLES = new Set([
  "textbox",
  "searchbox",
  "combobox",
  "spinbutton",
  "slider",
  "listbox",
  "option",
  "menu",
  "menubar",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "tab",
  "tablist",
  "tree",
  "treeitem",
  "grid",
  "gridcell",
  "radio",
  "radiogroup",
  "scrollbar",
]);

/**
 * 弹层打开着:带 `aria-haspopup` 的触发器 / 组合框处于 `aria-expanded="true"`、库的锚定浮层、antd 的下拉 / 气泡(隐藏态的类要排除)。
 * 不能只认 `aria-expanded`:折叠区 / 侧栏分组的披露按钮展开时同样带它,那不是弹层。
 */
const OPEN_POPUP =
  '[aria-haspopup][aria-expanded="true"], [role="combobox"][aria-expanded="true"], [data-part="anchored-popover"], .ant-select-dropdown:not(.ant-select-dropdown-hidden), .ant-dropdown:not(.ant-dropdown-hidden), .ant-picker-dropdown:not(.ant-picker-dropdown-hidden), .ant-popover:not(.ant-popover-hidden)';

function editableOrArrowWidget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (isTypingTarget(target)) return true;
  const editable = target.closest("[contenteditable]");
  if (editable && editable.getAttribute("contenteditable") !== "false") return true;
  const roled = target.closest("[role]");
  const role = roled?.getAttribute("role");
  return role !== null && role !== undefined && ARROW_ROLES.has(role);
}

/** 这次按键是否该让给别的东西(纯判断,便于单测)。 */
export function recordNavKeyYields(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || isImeKeyEvent(event)) return true;
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return true;
  if (editableOrArrowWidget(event.target)) return true;
  return showingModals().length > 0 || document.querySelector(OPEN_POPUP) !== null;
}

export function useRecordNavKeys({ onPrev, onNext, enabled = true }: RecordNavKeysOptions): void {
  // 最新的处理函数放 ref:监听器只随 enabled 挂卸,宿主每次渲染传内联函数也不重挂。
  const handlers = useRef({ onPrev, onNext });
  useEffect(() => {
    handlers.current = { onPrev, onNext };
  });
  useEffect(() => {
    if (!enabled) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      const handler = event.key === "ArrowLeft" ? handlers.current.onPrev : handlers.current.onNext;
      if (!handler || recordNavKeyYields(event)) return;
      event.preventDefault();
      handler();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}

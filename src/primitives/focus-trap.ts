import { useEffect, type RefObject } from "react";

import { isCoveredByModal } from "./topmost-modal";

/**
 * 打开时接收首个焦点的目标:真实 DOM 元素,或带 `focus()` 的句柄(库 `Field*` 适配件的焦点句柄、antd `Input.TextArea` /
 * `Input` 的 ref 都是这种形状),宿主不必再自己把句柄转成元素。
 */
export type InitialFocusTarget = HTMLElement | { focus(options?: FocusOptions): void };

export const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusablesIn(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) =>
      (el.offsetParent !== null || el === document.activeElement) &&
      el.tabIndex >= 0 &&
      el.closest("[hidden],[inert]") === null,
  );
}

/**
 * 焦点在容器外时是否拉回:只拉回落在 body / 无焦点 / 文档顺序在容器之前的背景上的焦点。
 * 之后打开、传送到 body 的层(容器里弹出的浮层、筛选 / 列设置面板、antd Popover)不抢。
 */
function isBehind(container: HTMLElement, activeEl: Element | null): boolean {
  if (!activeEl || activeEl === document.body || activeEl === document.documentElement) return true;
  return (container.compareDocumentPosition(activeEl) & Node.DOCUMENT_POSITION_PRECEDING) !== 0;
}

/** Tab 落点:返回要聚焦的元素,null = 交给浏览器默认。 */
function tabTarget(container: HTMLElement, shiftKey: boolean): HTMLElement | null {
  const activeEl = document.activeElement;
  const inside = activeEl !== null && container.contains(activeEl);
  if (!inside && !isBehind(container, activeEl)) return null;
  const items = focusablesIn(container);
  if (items.length === 0) return container;
  const first = items[0];
  const last = items[items.length - 1];
  // 焦点在背景上(点了背景、宿主脚本移走了焦点):Tab 拉回首个、Shift+Tab 拉回末个。
  if (!activeEl || !inside) return shiftKey ? last : first;
  return wrapTarget(container, activeEl, first, last, shiftKey);
}

/** 焦点在容器内:首尾环绕。 */
function wrapTarget(container: HTMLElement, activeEl: Element, first: HTMLElement, last: HTMLElement, shiftKey: boolean): HTMLElement | null {
  if (shiftKey) return activeEl === first || activeEl === container ? last : null;
  return activeEl === last ? first : null;
}

/** 面板内第一个可聚焦元素,没有时为 null。 */
function firstFocusable(container: HTMLElement): HTMLElement | null {
  return focusablesIn(container)[0] ?? null;
}

/** 首个焦点给目标;失败时回落到首个可聚焦元素,再到面板本身。 */
function focusInitial(container: HTMLElement, target: InitialFocusTarget | null | undefined): void {
  if (target) {
    try {
      target.focus();
    } catch {
      // 句柄的 focus() 失败:走下面的回落。
    }
    if (container.contains(document.activeElement)) return;
    (firstFocusable(container) ?? container).focus();
    return;
  }
  container.focus();
}

/**
 * 模态容器的焦点:进入移到容器,Tab 在内环绕(焦点落到背景上时拉回),关闭还给打开前的焦点。Dialog / SlideOver / 抽屉共用。
 * 首个焦点用 `initialFocusRef`,不要用 `autoFocus`(它早于本 effect 移走焦点,打开前的焦点会记错)。
 */
export function useFocusTrap(
  container: HTMLElement | null,
  active: boolean,
  initialFocusRef?: RefObject<InitialFocusTarget | null>,
) {
  useEffect(() => {
    if (!container || !active) return;
    // 先记住打开前的焦点,再移动焦点 —— 顺序不能反。
    const previouslyFocused = document.activeElement as HTMLElement | null;
    focusInitial(container, initialFocusRef?.current);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || event.defaultPrevented || isCoveredByModal(container)) return;
      const target = tabTarget(container, event.shiftKey);
      if (!target) return;
      event.preventDefault();
      target.focus();
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [container, active, initialFocusRef]);
}

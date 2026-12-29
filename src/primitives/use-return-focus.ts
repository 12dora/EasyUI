"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * 记住焦点进入某块界面(吸底栏、通知区…)之前的元素(document 级 focusin 捕获,只记这块界面之外的目标);
 * 返回的 restore 在焦点仍停在这块界面里(或随它卸载掉到 `<body>`)时把焦点还回去 ——
 * 若操作自己把焦点挪去了别处(如打开对话框),不抢回来。Toaster 与 SaveBar 共用。
 *
 * `isInside`:元素是否属于这块界面;每次渲染可以是新函数,取最新一份。
 */
export function useReturnFocus(isInside: (element: Element) => boolean): () => void {
  const returnRef = useRef<HTMLElement | null>(null);
  const insideRef = useRef(isInside);
  useEffect(() => {
    insideRef.current = isInside;
  });
  useEffect(() => {
    const remember = (target: EventTarget | null) => {
      if (target instanceof HTMLElement && target !== document.body && !insideRef.current(target)) {
        returnRef.current = target;
      }
    };
    remember(document.activeElement);
    const onFocusIn = (event: FocusEvent) => remember(event.target);
    document.addEventListener("focusin", onFocusIn, true);
    return () => document.removeEventListener("focusin", onFocusIn, true);
  }, []);
  return useCallback(() => {
    const target = returnRef.current;
    if (!target?.isConnected) return;
    const active = document.activeElement;
    const focusLost = !active || active === document.body || insideRef.current(active);
    if (focusLost) target.focus({ preventScroll: true });
  }, []);
}

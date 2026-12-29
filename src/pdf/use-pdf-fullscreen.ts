"use client";

import { useCallback, useEffect, useSyncExternalStore, type KeyboardEvent, type RefObject } from "react";

export interface PdfFullscreen {
  /** 浏览器允许元素全屏(`document.fullscreenEnabled`)且宿主没关 `fullscreen`:false 时不画按钮、`f` 不响应。 */
  available: boolean;
  /** `document.fullscreenElement` 就是外框。 */
  active: boolean;
  toggle: () => void;
}

/** 请求被拒(没有用户手势、权限策略禁止)时保持原状,不抛到界面上。 */
async function switchFullscreen(root: HTMLElement): Promise<void> {
  try {
    if (document.fullscreenElement === root) await document.exitFullscreen();
    else await root.requestFullscreen();
  } catch {
    // 浏览器拒绝全屏:外框状态由 fullscreenchange 决定,这里不改。
  }
}

function canFullscreen(): boolean {
  return typeof document !== "undefined" && document.fullscreenEnabled === true && typeof Element.prototype.requestFullscreen === "function";
}

function subscribeFullscreen(onChange: () => void): () => void {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}

const neverSubscribe = () => () => undefined;
const notAvailable = () => false;

/**
 * 外框全屏:对 `rootRef` 调 Fullscreen API,状态跟随 `fullscreenchange`(Esc / 浏览器自己退出时也同步)。
 * 退出后焦点回外框;外框卸载或 `enabled` 变 false 时若仍在全屏则退出。可用性只在客户端读(服务端渲染与首帧一致,不闪按钮)。
 */
export function usePdfFullscreen(rootRef: RefObject<HTMLElement | null>, enabled: boolean): PdfFullscreen {
  const supported = useSyncExternalStore(neverSubscribe, canFullscreen, notAvailable);
  const active = useSyncExternalStore(subscribeFullscreen, () => document.fullscreenElement !== null && document.fullscreenElement === rootRef.current, notAvailable);
  const available = enabled && supported;
  useEffect(() => {
    const root = rootRef.current;
    if (!available || !root) return undefined;
    let was = document.fullscreenElement === root;
    const onChange = () => {
      const now = document.fullscreenElement === root;
      if (was && !now) root.focus();
      was = now;
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      if (document.fullscreenElement === root) void switchFullscreen(root);
    };
  }, [rootRef, available]);
  const toggle = useCallback(() => {
    const root = rootRef.current;
    if (root) void switchFullscreen(root);
  }, [rootRef]);
  return { available, active: available && active, toggle };
}

/** 单按 `f`(无修饰键;Ctrl/⌘+F 是查找)。输入框内的按键由调用方先排除。 */
export function isFullscreenKey(event: KeyboardEvent<HTMLElement>): boolean {
  return event.key.toLowerCase() === "f" && !event.ctrlKey && !event.metaKey && !event.altKey;
}

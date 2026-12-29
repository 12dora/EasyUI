"use client";

import { useEffect, type PointerEvent as ReactPointerEvent } from "react";

import { panelBounds, type Bounds, type PanelBoundsInput, type Size } from "./viewport-panel-model";

/**
 * 拖动面板与 DOM 打交道的那一层:量边界、会话存档、监听会改变边界的变化。
 * 面板自身尺寸走 `useElementSize`(全库唯一的量尺寸钩子),不在这里量。
 * 纯几何在 `viewport-panel-model.ts`,手势接线在 `use-viewport-panel.ts`。
 */

export interface PanelLayout {
  size: Size;
  bounds: Bounds;
}

export const EMPTY_LAYOUT: PanelLayout = { size: { width: 0, height: 0 }, bounds: { left: 0, top: 0, right: 0, bottom: 0 } };

/**
 * 缺省边界:整个视口,纵向收在外壳 `<main>`(主区滚动根)的可视矩形里。
 * 拿不到 `<main>`(自绘外壳、打印框)时按整个视口算。宿主有吸顶页眉、内容栏、页脚时自己写 `getBounds`。
 */
export function readMainBounds(): PanelBoundsInput {
  const rect = document.querySelector("main")?.getBoundingClientRect();
  return {
    viewport: { width: window.innerWidth, height: window.innerHeight },
    frame: rect && rect.height > 0 ? { top: rect.top, bottom: rect.bottom } : null,
  };
}

/** 面板尺寸由 `useElementSize` 量好传进来,这里只量边界;尺寸还是 0(未布局)时返回 null。 */
export function measurePanel(size: Size, getBounds: () => PanelBoundsInput): PanelLayout | null {
  if (typeof window === "undefined" || (size.width <= 0 && size.height <= 0)) return null;
  return { size, bounds: panelBounds(getBounds()) };
}

export function sameLayout(a: PanelLayout | null, b: PanelLayout): boolean {
  if (!a) return false;
  const { size, bounds } = a;
  return (
    size.width === b.size.width && size.height === b.size.height &&
    bounds.left === b.bounds.left && bounds.top === b.bounds.top && bounds.right === b.bounds.right && bounds.bottom === b.bounds.bottom
  );
}

export function releaseCapture(event: ReactPointerEvent<HTMLElement>): void {
  const target = event.currentTarget;
  if (target.hasPointerCapture?.(event.pointerId)) target.releasePointerCapture?.(event.pointerId);
}

/** 标在拖柄按钮(键盘把手)上:它本身是按钮,但按住它照样起拖。 */
export const PANEL_GRIP_ATTR = "data-panel-grip";

/** 拖柄行里的按钮、链接、输入框照常响应,不从它们身上起拖(`PANEL_GRIP_ATTR` 标记的把手除外)。 */
export function startsOnControl(event: { target: EventTarget | null; currentTarget: HTMLElement }): boolean {
  const target = event.target;
  if (!(target instanceof Element) || target === event.currentTarget) return false;
  const control = target.closest("button, a[href], input, select, textarea, [role='button'], [contenteditable='true']");
  if (!control || control.hasAttribute(PANEL_GRIP_ATTR)) return false;
  return event.currentTarget.contains(control);
}

/** 会话存档:隐私模式下 sessionStorage 会抛,读写都当没这回事。 */
export function readSession(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeSession(key: string, value: string): void {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // 存不下不影响这一次会话里的拖动。
  }
}

/**
 * 边界可能变了就重新量一遍(合并到一帧):视口 resize、捕获阶段 scroll(主区自己滚,滚动事件不冒泡到 window),
 * 以及 `targets`(`<main>` 与宿主 `observe` 的节点)尺寸变化。这里的 ResizeObserver 只当「变了」的信号,
 * 不读尺寸 —— 尺寸由 `getBounds` 量。`targets` 每次测量前重查,晚出现的节点也会被接上。
 */
export function useObservedLayout(measure: () => void, targets: () => readonly (Element | null)[]): void {
  useEffect(() => {
    let frame = 0;
    const observed = new WeakSet<Element>();
    let observer: ResizeObserver | null = null;
    const run = () => {
      frame = 0;
      for (const element of targets()) {
        if (!element || observed.has(element)) continue;
        observed.add(element);
        observer?.observe(element);
      }
      measure();
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(run);
    };
    observer = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
    schedule();
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, { capture: true, passive: true });
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, { capture: true });
      observer?.disconnect();
    };
  }, [measure, targets]);
}

/**
 * 拖动期间的两件全局事:窗口层的抬起 / 取消兜底(指针捕获被系统收走时拖柄自己的 `pointerup` 不触发),
 * 以及禁掉文本选中(指针划过正文时 `preventDefault` 已拦不住)。
 */
export function useDragSideEffects(dragging: boolean, finish: () => void): void {
  useEffect(() => {
    if (!dragging) return undefined;
    const root = document.documentElement;
    root.classList.add("select-none");
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    return () => {
      root.classList.remove("select-none");
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
    };
  }, [dragging, finish]);
}

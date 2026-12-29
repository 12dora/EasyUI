"use client";

import { useEffect, useRef, type RefObject, type TouchEvent } from "react";
import type { PdfjsDocument } from "./pdfjs-like";

/** 触屏横滑翻页的最小水平位移(px);水平位移还须明显大于竖直位移,竖向滚动不误翻。 */
const PDF_SWIPE_MIN_DISTANCE = 48;
const SWIPE_DOMINANCE = 1.5;

/** 一次横滑的翻页方向;位移不够、偏竖直时为 null。左滑(手指向左)= 下一页。 */
export function swipeDirection(dx: number, dy: number): "prev" | "next" | null {
  if (Math.abs(dx) < PDF_SWIPE_MIN_DISTANCE || Math.abs(dx) <= Math.abs(dy) * SWIPE_DOMINANCE) return null;
  return dx < 0 ? "next" : "prev";
}

/** 页面比内容区宽(放大后)时横滑是平移画面,不翻页。 */
function overflowsHorizontally(element: HTMLElement | null): boolean {
  return element !== null && element.scrollWidth > element.clientWidth + 1;
}

/**
 * 内容区触屏横滑翻页:单指、水平为主、位移 ≥ 48px;双指缩放与放大后的平移不触发。
 * 用触摸事件而不是指针事件:浏览器接管滚动后指针事件会被取消,touchend 仍然到达。
 */
export function useSwipePaging(viewportRef: RefObject<HTMLElement | null>, enabled: boolean, turn: (direction: "prev" | "next") => void) {
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (event: TouchEvent<HTMLElement>) => {
    const touch = event.touches[0];
    startRef.current = enabled && event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY } : null;
  };
  const onTouchEnd = (event: TouchEvent<HTMLElement>) => {
    const start = startRef.current;
    startRef.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch || overflowsHorizontally(viewportRef.current)) return;
    const direction = swipeDirection(touch.clientX - start.x, touch.clientY - start.y);
    if (direction) turn(direction);
  };
  const onTouchCancel = () => {
    startRef.current = null;
  };
  return { onTouchStart, onTouchEnd, onTouchCancel };
}

/** 翻到最后一页时通知一次(每份打开的文档一次;单页文档打开即通知)。重试或换文档后重新计。 */
export function useReachedEnd(doc: PdfjsDocument | null, page: number, onReachedEnd?: () => void): void {
  const callbackRef = useRef(onReachedEnd);
  const notifiedRef = useRef<PdfjsDocument | null>(null);
  useEffect(() => {
    callbackRef.current = onReachedEnd;
  });
  useEffect(() => {
    if (!doc || page !== doc.numPages || notifiedRef.current === doc) return;
    notifiedRef.current = doc;
    callbackRef.current?.();
  }, [doc, page]);
}

/** 打开的文档第一次画出页面时通知一次(重试重开是新文档,重新计)。返回值交给画布的 `onDrawn`。 */
export function useFirstDraw(doc: PdfjsDocument | null, onReady?: () => void) {
  const reported = useRef<PdfjsDocument | null>(null);
  return () => {
    if (!doc || reported.current === doc) return;
    reported.current = doc;
    onReady?.();
  };
}

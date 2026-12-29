"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

/** 平移结束后的余量:等最后一帧落定再测。 */
const SETTLE_MARGIN_MS = 32;

function contains(rect: DOMRect, x: number, y: number): boolean {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

/** 指针所在的那张卡(`data-toast-id`);卡片是 pointer-events-none,只能比几何。 */
function toastIdAt(stack: HTMLElement, x: number, y: number): string | null {
  for (const card of stack.children) {
    const id = card instanceof HTMLElement ? card.dataset.toastId : undefined;
    if (id && contains(card.getBoundingClientRect(), x, y)) return id;
  }
  return null;
}

/**
 * 悬停判定走几何而不是 mouseenter:卡片是 pointer-events-none(见 ToastCard 注释),拿不到 hover 事件。
 * 整个通知栈只挂一个 document 的 passive pointermove,按帧合并后一次命中测试;没有计时 toast 时不挂。
 * 栈内容变化(`stackKey`)时按最后的指针位置重测,关掉的卡不会把悬停状态留给后来同 id 的卡。
 * 栈内容变化后卡片会平移到新位置(FLIP):`settleMs` 后再测一次,指针没动时也能摘掉已移开的卡上的悬停(否则它的计时一直暂停)。
 * 返回被指针压住的 toast id。
 */
export function useToastHover(stackRef: RefObject<HTMLElement | null>, enabled: boolean, stackKey: string, settleMs = 0): string | null {
  const [hovered, setHovered] = useState<string | null>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const retest = useRef<() => void>(() => undefined);
  useEffect(() => {
    if (!enabled) return;
    let frame = 0;
    const hitTest = () => {
      frame = 0;
      const stack = stackRef.current;
      const at = pointer.current;
      const id = stack && at ? toastIdAt(stack, at.x, at.y) : null;
      setHovered((current) => (current === id ? current : id));
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(hitTest);
    };
    const onPointerMove = (event: PointerEvent) => {
      pointer.current = { x: event.clientX, y: event.clientY };
      schedule();
    };
    retest.current = schedule;
    document.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      retest.current = () => undefined;
      document.removeEventListener("pointermove", onPointerMove);
      if (frame !== 0) cancelAnimationFrame(frame);
      setHovered(null);
    };
  }, [stackRef, enabled]);
  // 栈里的卡换了(关掉 / 新推入):按最后的指针位置重测,不沿用旧卡的悬停状态。
  useEffect(() => {
    retest.current();
    if (settleMs <= 0) return undefined;
    const timer = window.setTimeout(() => retest.current(), settleMs + SETTLE_MARGIN_MS);
    return () => window.clearTimeout(timer);
  }, [stackKey, settleMs]);
  return enabled ? hovered : null;
}

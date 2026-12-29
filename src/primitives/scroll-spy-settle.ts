"use client";

import { useCallback, useEffect, useMemo, useRef, type RefObject } from "react";

/**
 * 程序化滚动的抑制上限:平滑滚动一般在这之前由 `scrollend` /「安静一小会儿」收尾,
 * 单靠墙上时钟收尾时,长页面的滚动还在路上就放开了跟随,刚点的那一项会被一路掠过的分区顶掉。
 */
export const SCROLL_SETTLE_MS = 700;

/** 多久没有滚动事件算「停了」(没有 `scrollend` 的浏览器走这条)。 */
export const SCROLL_QUIET_MS = 100;

export interface ScrollSettle {
  /** 现在是否还在抑制窗口里。 */
  suppressed: () => boolean;
  /** 起一个抑制窗口;`instant` = 这次是直接跳(下一帧就收)。 */
  begin: (instant: boolean) => void;
}

/**
 * 程序化滚动的「到站」判定:有 `scrollend` 用它,没有用「安静 100ms」,两条都不灵时 700ms 封顶。
 * 收尾后回调一次,抑制期间攒下的位置变化在放开的那一刻重判。卸载时摘掉监听且不再回调。
 */
export function useScrollSettle(rootRef: RefObject<Element | null>, onSettled: () => void): ScrollSettle {
  const activeRef = useRef(false);
  const detachRef = useRef<(() => void) | null>(null);
  const onSettledRef = useRef(onSettled);
  useEffect(() => {
    onSettledRef.current = onSettled;
  });

  const release = useCallback(() => {
    detachRef.current?.();
    detachRef.current = null;
    if (!activeRef.current) return;
    activeRef.current = false;
    onSettledRef.current();
  }, []);

  const begin = useCallback(
    (instant: boolean) => {
      detachRef.current?.();
      activeRef.current = true;
      detachRef.current = instant ? afterFrame(release) : untilQuiet(rootRef.current, release);
    },
    [release, rootRef],
  );

  useEffect(
    () => () => {
      activeRef.current = false;
      detachRef.current?.();
      detachRef.current = null;
    },
    [],
  );

  return useMemo(() => ({ suppressed: () => activeRef.current, begin }), [begin]);
}

/** 下一帧收:瞬时跳转没有动画要等。 */
function afterFrame(done: () => void): () => void {
  if (typeof window.requestAnimationFrame !== "function") {
    const timer = window.setTimeout(done, 0);
    return () => window.clearTimeout(timer);
  }
  const frame = window.requestAnimationFrame(done);
  return () => window.cancelAnimationFrame(frame);
}

/** 等滚动真的停下来:`scrollend` 优先,其次「安静一小会儿」,最后封顶。 */
function untilQuiet(root: Element | null, done: () => void): () => void {
  const target: EventTarget = root ?? window;
  let quiet = 0;
  const cap = window.setTimeout(settle, SCROLL_SETTLE_MS);
  target.addEventListener("scroll", onScroll, { passive: true });
  if ("onscrollend" in window) target.addEventListener("scrollend", settle);
  onScroll();
  return cleanup;

  function onScroll(): void {
    window.clearTimeout(quiet);
    quiet = window.setTimeout(settle, SCROLL_QUIET_MS);
  }

  function settle(): void {
    cleanup();
    done();
  }

  function cleanup(): void {
    window.clearTimeout(quiet);
    window.clearTimeout(cap);
    target.removeEventListener("scroll", onScroll);
    target.removeEventListener("scrollend", settle);
  }
}

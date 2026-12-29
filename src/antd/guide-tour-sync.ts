"use client";

import { useEffect, useRef } from "react";

/** 打开后的稳定窗口:目标矩形连续 2 帧不变,或超过这个时长,就停止逐帧复查。 */
const SETTLE_MAX_MS = 600;
const SETTLE_STABLE_FRAMES = 2;
const EPSILON = 0.01;

type Rect = Pick<DOMRect, "left" | "top" | "width" | "height">;

function readRect(el: HTMLElement | null): Rect | null {
  if (!el) return null;
  const { left, top, width, height } = el.getBoundingClientRect();
  return { left, top, width, height };
}

function sameRect(a: Rect | null, b: Rect | null): boolean {
  if (!a || !b) return a === b;
  return (
    Math.abs(a.left - b.left) < EPSILON &&
    Math.abs(a.top - b.top) < EPSILON &&
    Math.abs(a.width - b.width) < EPSILON &&
    Math.abs(a.height - b.height) < EPSILON
  );
}

/** 与 rc-tour `isInViewPort` 同口径:它对视口外的目标会 `scrollIntoView`,同步时不能去触发。 */
function fullyInViewport(rect: Rect): boolean {
  const width = window.innerWidth || document.documentElement.clientWidth;
  const height = window.innerHeight || document.documentElement.clientHeight;
  return rect.top >= 0 && rect.left >= 0 && rect.left + rect.width <= width && rect.top + rect.height <= height;
}

/**
 * 让 rc-tour 重新量目标矩形。
 * rc-tour 2.4 的 `useTarget.updatePos` 是稳定的 `useEvent` 回调,只在 layout effect(依赖 `[targetElement, open, updatePos]`)
 * 与 `window` 的 `resize` / `scroll` 监听里执行,普通重渲染不会重量。所以在 `window` 上派发 `scroll`:
 * 事件在 `window` 上派发时传播路径只有 [window],不会再进入下面挂在 `document` 上的捕获监听,不会自激循环。
 */
function requestRemeasure(): void {
  window.dispatchEvent(new Event("scroll"));
}

/**
 * 打开期间盯住目标矩形,变了就让 rc-tour 重量(见 `requestRemeasure`)。返回清理函数。
 * 触发源:`document` 捕获 `scroll`(内部滚动容器的 scroll 不冒泡)、`window` `resize`、目标与根元素的 `ResizeObserver`、
 * 捕获 `animationend` / `transitionend`,以及打开后的逐帧稳定窗口(目标的入场位移跑完前 rc-tour 量到的是中途位置)。
 * 每帧最多更新一次;目标在视口外时不触发(rc-tour 会把它滚回来,和用户抢滚动),矩形留旧值,回到视口内再同步。
 */
export function startTargetSync(resolveTarget: () => HTMLElement | null): () => void {
  let frame = 0;
  let stopped = false;
  let last = readRect(resolveTarget());
  let observed: HTMLElement | null = null;
  let settleStart = performance.now();
  let stableFrames = 0;

  const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => schedule());

  const syncObserved = (el: HTMLElement | null): void => {
    if (!observer || el === observed) return;
    if (observed) observer.unobserve(observed);
    observed = el;
    if (el) observer.observe(el);
  };

  /** 复查一次;矩形变了返回 true。 */
  const check = (): boolean => {
    const el = resolveTarget();
    syncObserved(el);
    const rect = readRect(el);
    if (sameRect(rect, last)) return false;
    if (rect && !fullyInViewport(rect)) return false;
    last = rect;
    requestRemeasure();
    return true;
  };

  const tick = (): void => {
    frame = 0;
    if (stopped) return;
    stableFrames = check() ? 0 : stableFrames + 1;
    const settling = stableFrames < SETTLE_STABLE_FRAMES && performance.now() - settleStart < SETTLE_MAX_MS;
    if (settling) schedule();
  };

  function schedule(): void {
    if (stopped || frame) return;
    frame = window.requestAnimationFrame(tick);
  }

  const restartSettle = (): void => {
    settleStart = performance.now();
    stableFrames = 0;
    schedule();
  };

  const onScroll = (): void => schedule();
  const onTransition = (): void => restartSettle();
  const root = document.documentElement;
  document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  document.addEventListener("animationend", onTransition, true);
  document.addEventListener("transitionend", onTransition, true);
  window.addEventListener("resize", onScroll);
  observer?.observe(root);
  restartSettle();

  return () => {
    stopped = true;
    if (frame) window.cancelAnimationFrame(frame);
    document.removeEventListener("scroll", onScroll, true);
    document.removeEventListener("animationend", onTransition, true);
    document.removeEventListener("transitionend", onTransition, true);
    window.removeEventListener("resize", onScroll);
    observer?.disconnect();
  };
}

/**
 * GuideTour 的高亮孔跟随目标:打开期间(含换步,`stepKey` 变化)盯住 `resolveTarget()` 的矩形。
 * `resolveTarget` 走 ref,宿主每次传新箭头函数不会重挂监听。
 */
export function useTourTargetSync(open: boolean, resolveTarget: () => HTMLElement | null, stepKey: number | string = 0): void {
  const latest = useRef(resolveTarget);
  useEffect(() => {
    latest.current = resolveTarget;
  });
  useEffect(() => {
    if (!open) return undefined;
    return startTargetSync(() => latest.current());
  }, [open, stepKey]);
}

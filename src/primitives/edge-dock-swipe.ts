"use client";

/**
 * 悬浮条的触屏横向右滑收起(仅响应触屏主指针;鼠标与触控笔使用收起按钮):
 * - 忽略 `currentTarget` 之外(如 Portal 弹层)及交互控件(按钮、链接、输入框等)上的起点;
 * - 超过小死区(`EDGE_DOCK_SWIPE_SLOP_PX`)后决定方向:纵向优先让给页面滚动,左滑放弃;
 * - 第二根手指按下时立即取消本次手势,让给双指缩放;
 * - 锁定横向右滑后跟随手指平移并轻淡出(减少动态或 MotionPolicy none 时不施加位移 / 过渡);
 * - 松手以释放点实时位移 `clientX - startX` 判定:≥ 阈值(`EDGE_DOCK_SWIPE_THRESHOLD_PX`)即收起,否则弹回;
 * - 仅吞掉刚刚结束的这次手势紧随其后的合成 click,新的按下 / 键盘操作或下一宏任务自动清除抑制。
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";

/** 判定为滑动前的死区(px):低于它算点击 / 抖动,不拦截滚动与点按。 */
export const EDGE_DOCK_SWIPE_SLOP_PX = 8;
/** 向右拖过这段距离(px)松手即收起停靠。 */
export const EDGE_DOCK_SWIPE_THRESHOLD_PX = 48;

const INTERACTIVE_TARGET = [
  "button",
  "a",
  "input",
  "select",
  "textarea",
  "label",
  "summary",
  '[role="button"]',
  '[role="link"]',
  '[contenteditable="true"]',
].join(",");

function containsTarget(boundary: Element, target: EventTarget | null): target is Element {
  return target instanceof Element && boundary.contains(target);
}

function isInteractiveTarget(target: Element, boundary: Element): boolean {
  const hit = target.closest(INTERACTIVE_TARGET);
  return Boolean(hit && hit !== boundary && boundary.contains(hit));
}

function capturePointer(node: Element, pointerId: number): void {
  try {
    node.setPointerCapture?.(pointerId);
  } catch {
    // 合成指针事件 / 虚拟 DOM 可能不支持 pointer capture。
  }
}

function releasePointer(node: Element | null, pointerId: number): void {
  try {
    if (node?.hasPointerCapture?.(pointerId)) node.releasePointerCapture(pointerId);
  } catch {
    // 忽略。
  }
}

interface SwipeSession {
  pointerId: number;
  startX: number;
  startY: number;
  locked: boolean;
  node: HTMLElement;
}

export interface EdgeDockSwipeOptions {
  /** 允许滑动收起(可收起且当前处于展开态)。 */
  enabled: boolean;
  /** 允许跟手位移动效(减少动态 / MotionPolicy none 时为 false)。 */
  animated: boolean;
  /** 拖过阈值松手时的收起回调。 */
  onCollapse: () => void;
}

export interface EdgeDockSwipeResult {
  dragging: boolean;
  /** 拖动中的内联位移样式;未拖动或无动效时为 undefined。 */
  style: CSSProperties | undefined;
  handlers: {
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
    onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
    onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
    onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void;
    onClickCapture: (event: ReactMouseEvent<HTMLElement>) => void;
    onKeyDownCapture: (event: ReactKeyboardEvent<HTMLElement>) => void;
  };
}

function dragStyleOf(offset: number, animated: boolean): CSSProperties | undefined {
  if (!animated || offset <= 0) return undefined;
  const opacity = Math.max(0.4, 1 - offset / (EDGE_DOCK_SWIPE_THRESHOLD_PX * 2.5));
  return { transform: `translateX(${offset}px)`, opacity, transition: "none" };
}

/** 水平方向判定:向右且水平分量明显大于纵向。 */
function shouldLockHorizontal(dx: number, dy: number): "lock" | "abort" | "wait" {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX < EDGE_DOCK_SWIPE_SLOP_PX && absY < EDGE_DOCK_SWIPE_SLOP_PX) return "wait";
  return absY >= absX || dx <= 0 ? "abort" : "lock";
}

function startSession(event: ReactPointerEvent<HTMLElement>): SwipeSession | null {
  if (event.defaultPrevented || event.isPrimary === false) return null;
  if (!containsTarget(event.currentTarget, event.target)) return null;
  if (isInteractiveTarget(event.target, event.currentTarget)) return null;
  return {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    locked: false,
    node: event.currentTarget,
  };
}

function advanceSession(session: SwipeSession, event: ReactPointerEvent<HTMLElement>): number | "wait" | "abort" {
  const dx = event.clientX - session.startX;
  const dy = event.clientY - session.startY;
  if (!session.locked) {
    const verdict = shouldLockHorizontal(dx, dy);
    if (verdict !== "lock") return verdict;
    session.locked = true;
    capturePointer(session.node, session.pointerId);
  }
  return Math.max(0, dx);
}

/** 管理刚刚结束的滑动手势后的单次合成 click 抑制。 */
function useTrailingClickSuppression() {
  const armedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = useCallback(() => {
    armedRef.current = false;
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const arm = useCallback(() => {
    clear();
    armedRef.current = true;
    timerRef.current = setTimeout(() => {
      armedRef.current = false;
      timerRef.current = null;
    }, 0);
  }, [clear]);

  useEffect(() => clear, [clear]);

  const consume = useCallback(
    (event: ReactMouseEvent<HTMLElement>) => {
      if (!armedRef.current) return;
      clear();
      event.preventDefault();
      event.stopPropagation();
    },
    [clear],
  );

  return { arm, clear, consume };
}

export function useEdgeDockSwipe({ enabled, animated, onCollapse }: EdgeDockSwipeOptions): EdgeDockSwipeResult {
  const sessionRef = useRef<SwipeSession | null>(null);
  const onCollapseRef = useRef(onCollapse);
  onCollapseRef.current = onCollapse;
  const [drag, setDrag] = useState<{ active: boolean; offset: number }>({ active: false, offset: 0 });
  const suppress = useTrailingClickSuppression();

  const abort = useCallback(() => {
    const current = sessionRef.current;
    if (current) releasePointer(current.node, current.pointerId);
    sessionRef.current = null;
    setDrag((prev) => (prev.active || prev.offset !== 0 ? { active: false, offset: 0 } : prev));
  }, []);

  useEffect(() => {
    if (!enabled) abort();
  }, [enabled, abort]);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      suppress.clear();
      if (!enabled || event.pointerType !== "touch") return;
      if (!containsTarget(event.currentTarget, event.target)) return;
      if (sessionRef.current && sessionRef.current.pointerId !== event.pointerId) {
        abort();
        return;
      }
      const next = startSession(event);
      if (next) sessionRef.current = next;
    },
    [enabled, abort, suppress],
  );

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const session = sessionRef.current;
      if (!session || session.pointerId !== event.pointerId) return;
      const next = advanceSession(session, event);
      if (next === "wait") return;
      if (next === "abort") abort();
      else setDrag({ active: true, offset: next });
    },
    [abort],
  );

  const onPointerUp = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const session = sessionRef.current;
      if (!session || session.pointerId !== event.pointerId) return;
      const { locked, startX } = session;
      const dx = event.clientX - startX;
      abort();
      if (!locked) return;
      suppress.arm();
      if (dx >= EDGE_DOCK_SWIPE_THRESHOLD_PX) onCollapseRef.current();
    },
    [abort, suppress],
  );

  const onPointerCancel = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (sessionRef.current?.pointerId === event.pointerId) abort();
    },
    [abort],
  );

  const onKeyDownCapture = useCallback(() => {
    suppress.clear();
  }, [suppress]);

  return {
    dragging: drag.active,
    style: drag.active ? dragStyleOf(drag.offset, animated) : undefined,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onClickCapture: suppress.consume,
      onKeyDownCapture,
    },
  };
}

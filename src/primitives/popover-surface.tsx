"use client";

import { forwardRef, useCallback, useLayoutEffect, useRef } from "react";
import type { ComponentPropsWithoutRef, ReactNode, Ref } from "react";
import { DURATION, MOTION } from "../motion";
import type { MotionProp } from "../motion-policy";
import { LayerBoundary } from "./layer-boundary";
import { useOverlayMotion } from "./use-overlay-motion";

/**
 * The shared popover enter convention. Timing matches MOTION.state
 * (`DURATION.fast` / `EASE_OUT_PAPER`) via CSS class `.easy-popover-enter`
 * (see theme.css — `--duration-fast`). No `motion/react` import so shell
 * language / notification menus do not pull the animation runtime onto the
 * global critical path.
 *
 * The caller owns open/close mounting. On unmount, the primitive retains an
 * inert visual clone for the CSS exit keyframe so conditional callers keep the
 * former opacity/translate exit without importing a motion runtime.
 * `motion` follows the nearest `<MotionPolicy>`: level none / reduced motion
 * skips the clone; reopening removes clones still exiting in the same parent.
 */
export const POPOVER_MOTION = {
  initial: { opacity: 0, y: -6, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -4, scale: 0.98 },
  transition: { duration: MOTION.state.duration, ease: MOTION.state.ease },
} as const;

type PopoverSurfaceProps = ComponentPropsWithoutRef<"div"> & {
  children: ReactNode;
  /** 入场 / 退场动效:缺省跟随最近的 `<MotionPolicy>`;`"none"` 关闭;`{ duration }`(秒)改时长。 */
  motion?: MotionProp;
};

const EXIT_CLONE_SELECTOR = ":scope > [data-popover-exit]";
const LIVE_SURFACE_SELECTOR = ':scope > [data-animation="popover-surface"]:not([data-popover-exit])';

/** 重新打开时清掉同一父节点里还在退场的旧克隆,避免新旧两层叠在一起。 */
function removeStaleClones(node: HTMLDivElement): void {
  const parent = node.parentElement;
  if (!parent) return;
  for (const clone of parent.querySelectorAll(EXIT_CLONE_SELECTOR)) clone.remove();
}

function setForwardedRef(ref: Ref<HTMLDivElement>, node: HTMLDivElement | null): void {
  if (typeof ref === "function") {
    ref(node);
  } else if (ref) {
    ref.current = node;
  }
}

/** exitMs = null(无动效)时不留克隆,随卸载立即消失。 */
function stageExit(node: HTMLDivElement, exitMs: number | null): void {
  if (exitMs === null) return;
  const parent = node.parentElement;
  if (!parent) return;
  const clone = node.cloneNode(true) as HTMLDivElement;
  clone.classList.remove("easy-popover-enter");
  clone.classList.add("easy-popover-exit");
  clone.setAttribute("aria-hidden", "true");
  clone.setAttribute("inert", "");
  clone.setAttribute("data-popover-exit", "true");
  clone.removeAttribute("data-test-id");
  for (const child of clone.querySelectorAll("[id], [data-test-id]")) {
    child.removeAttribute("id");
    child.removeAttribute("data-test-id");
  }

  // Layout-effect cleanup also runs once during React Strict Mode's mount
  // probe. Wait until that commit finishes and retain a clone only when the
  // original node was actually removed.
  queueMicrotask(() => {
    if (node.isConnected || !parent.isConnected) return;
    // 同一次提交里已经换上了新的弹层(关了马上又开):不再叠一个退场克隆。
    if (parent.querySelector(LIVE_SURFACE_SELECTOR)) return;
    parent.appendChild(clone);
    const timer = window.setTimeout(() => clone.remove(), exitMs);
    const finish = (event: AnimationEvent) => {
      if (event.target !== clone) return;
      window.clearTimeout(timer);
      clone.removeEventListener("animationend", finish);
      clone.remove();
    };
    clone.addEventListener("animationend", finish);
  });
}

// forwardRef so callers that measure/position the popover node (e.g. the
// remote-search listbox) can attach a ref to the DOM element.
/** 调用方自带任何 shadow-* 时不加默认阴影 —— Tailwind v4 中两个 shadow 工具类的胜负取决于样式表顺序,而非 className 顺序。 */
function defaultShadow(className: string): string {
  return /(^|\s|:)!?shadow-/.test(className) ? "" : "shadow-raised ";
}

export const PopoverSurface = forwardRef(function PopoverSurface(
  { children, className = "", motion, style, ...rest }: PopoverSurfaceProps,
  ref: Ref<HTMLDivElement>,
) {
  const nodeRef = useRef<HTMLDivElement>(null);
  const overlayMotion = useOverlayMotion(motion);
  // 卸载清理里读最新值:档位在打开期间变化时,以关闭那一刻为准。
  const exitMsRef = useRef<number | null>(null);
  const exitMs = overlayMotion.exitMs(DURATION.fast);
  useLayoutEffect(() => {
    exitMsRef.current = exitMs;
  }, [exitMs]);
  const attachRef = useCallback(
    (node: HTMLDivElement | null) => {
      nodeRef.current = node;
      setForwardedRef(ref, node);
    },
    [ref],
  );

  useLayoutEffect(() => {
    const node = nodeRef.current;
    if (node) removeStaleClones(node);
    return () => {
      if (node) stageExit(node, exitMsRef.current);
    };
  }, []);

  return (
    <div
      ref={attachRef}
      className={`easy-popover-enter ${defaultShadow(className)}${className}`.trim()}
      data-animation="popover-surface"
      data-easy-motion={overlayMotion.domLevel}
      style={overlayMotion.style ? { ...overlayMotion.style, ...style } : style}
      {...rest}
    >
      {/* 浮层内容不继承触发处的 Field 连线与局部尺寸(原地渲染的浮层也一样)。 */}
      <LayerBoundary>{children}</LayerBoundary>
    </div>
  );
});

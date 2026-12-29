"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

import type { MotionProp } from "../motion-policy";
import { swapPhaseClass, swapSurfaceStyle, useStateMotion, useSwapPhases } from "./swap-sequence";

/**
 * Crossfade between keyed async states without pulling `motion/react` into the
 * global critical path.
 *
 * States: `loading` | `ready` | `empty` | `error`。`error` 只用于可恢复的失败(组 / 抽屉 / 工作台主体里
 * 「加载失败 + 重试」),留在同一淡入淡出里;一闪而过的失败仍只用 toast。
 *
 * Timing matches `MOTION.state` / `DURATION.fast` via CSS classes in `theme.css`
 * (`--duration-fast`) and `MOTION_STATE_MS`. The `motion` prop / `MotionPolicy`
 * can retune or disable it; under `prefers-reduced-motion` or level `none`
 * the target state renders immediately with no opacity travel.
 */
export type AsyncSurfaceState = "loading" | "ready" | "empty" | "error";

export interface AsyncStateTransitionProps {
  state: AsyncSurfaceState;
  loading: ReactNode;
  ready: ReactNode;
  empty?: ReactNode;
  /** `state="error"` 时的内容(如带重试的 InlineNotice / AppErrorState);未传时该状态什么都不画。 */
  error?: ReactNode;
  /** Holds layout height across state swaps (number → px, or any CSS length). */
  minHeight?: number | string;
  className?: string;
  /** Test id on the outer wrapper. */
  testId?: string;
  /** state 档动效覆盖;"none" 时直接切换。缺省跟随 MotionPolicy(减弱动效总是优先)。 */
  motion?: MotionProp;
}

function contentFor(
  state: AsyncSurfaceState,
  slots: Pick<AsyncStateTransitionProps, "loading" | "ready" | "empty" | "error">,
): ReactNode {
  if (state === "loading") return slots.loading;
  if (state === "empty") return slots.empty ?? null;
  if (state === "error") return slots.error ?? null;
  return slots.ready;
}

export { asyncStateTimings } from "./swap-sequence";

/** 退场层里的焦点交接:移到最近的可聚焦祖先(带 tabindex),没有就失焦,不留在即将不可交互的节点里。 */
function handOffFocus(layer: HTMLElement): void {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !layer.contains(active)) return;
  const target = layer.parentElement?.closest<HTMLElement>("[tabindex]");
  if (target && !target.hasAttribute("inert")) target.focus({ preventScroll: true });
  else active.blur();
}

/** 淡出阶段:旧内容整层 inert + 对读屏隐藏(不可点击 / 聚焦,也不会被辅助技术读到),焦点交出去。 */
function useOutgoingLayer(outgoing: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (outgoing && ref.current) handOffFocus(ref.current);
  }, [outgoing]);
  return { ref, ...(outgoing ? { inert: true, "aria-hidden": true as const } : {}) };
}

/**
 * Crossfades `loading | ready | empty | error` content while holding a minimum height.
 * Uses a CSS opacity crossfade (not motion/react) so app shells can import it
 * without paying the animation-runtime tax on every route.
 */
export function AsyncStateTransition({
  state,
  loading,
  ready,
  empty,
  error,
  minHeight,
  className = "",
  testId,
  motion,
}: AsyncStateTransitionProps) {
  const timing = useStateMotion(motion);
  // 先出后入时序与 ValueSwap 共用(swap-sequence.ts):可打断且总收敛到最新状态,减少动态时立即替换。
  // 内容身份也会变(页签 / 视图)时由宿主外包 KeyedCrossfade,这里不带 key。
  // 淡出期间定格在旧状态最后一次的内容(几个插槽共用同一个元素时,新数据不会先在淡出层上出现)。
  const { displayed, phase, content } = useSwapPhases(state, contentFor(state, { loading, ready, empty, error }), timing);
  const style = swapSurfaceStyle(timing.customSpec, minHeight);
  const phaseClass = swapPhaseClass("easy-async-state", phase);
  // 新旧两个插槽渲染的是同一个元素(宿主给 empty / ready 传同一个表单):内容原地保留,不 inert、不交出焦点。
  const slots = { loading, ready, empty, error };
  const sameElement = Object.is(contentFor(displayed, slots), contentFor(state, slots));
  const outgoing = useOutgoingLayer(phase === "out" && !sameElement);

  return (
    <div
      {...outgoing}
      className={`easy-async-state ${phaseClass} ${className}`.trim()}
      style={style}
      data-test-id={testId}
      data-async-state={displayed}
      data-async-phase={phase}
    >
      {content}
    </div>
  );
}

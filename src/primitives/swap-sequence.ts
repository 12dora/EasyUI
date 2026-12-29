"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";

import { useMotion, useMotionLevel, type MotionProp, type MotionSpec } from "../motion-policy";

/**
 * 内部模块:state 档「先出后入」时序(淡出 → 换内容 → 淡入),AsyncStateTransition 与 ValueSwap 共用。
 * 只用 CSS 类 + 计时器,不引 motion/react(原因见 async-state-transition.tsx 顶部注释)。
 * 不在 package.json#exports 里;对外的逃生口是 value-swap.tsx 的 `useSwapSequence`(自带 state 档解析、内容暂存与元素属性)。
 */
export type SwapPhase = "in" | "out" | "steady";

/** 阶段类名:`<prefix>-out | -in | -steady`(完整字面量见 theme.css,例如 easy-async-state-out)。 */
export function swapPhaseClass(prefix: string, phase: SwapPhase): string {
  return `${prefix}-${phase}`;
}

/** 由 state 档规格推出淡出/淡入毫秒:淡出取一半时长(与历史 MOTION_STATE_MS 同算法)。 */
export function asyncStateTimings(durationS: number): { in: number; out: number } {
  const ms = durationS * 1000;
  return { in: Math.round(ms), out: Math.round(ms / 2) };
}

export interface StateMotion {
  /** true = 不动画(减少动态 / 级别 none / motion="none"),直接替换。 */
  reduceMotion: boolean;
  inMs: number;
  outMs: number;
  /** 仅在非默认级别或有覆盖时给出;默认级别保持无内联时长的历史 markup(CSS 令牌负责)。 */
  customSpec: MotionSpec | null;
}

/** state 档解析:null 规格 = 不动画;subtle 系数由 useMotion 内部应用。 */
export function useStateMotion(motion: MotionProp | undefined): StateMotion {
  const spec = useMotion("state", motion);
  const level = useMotionLevel();
  const timings = asyncStateTimings(spec?.duration ?? 0);
  const custom = spec !== null && (motion !== undefined || level !== "default");
  return { reduceMotion: spec === null, inMs: timings.in, outMs: timings.out, customSpec: custom ? spec : null };
}

/** 数字按 px,其余原样作为 CSS 长度。 */
export function cssLength(value: number | string): string {
  return typeof value === "number" ? `${value}px` : value;
}

/** 自定义规格 → 内联过渡/动画时长与曲线;null 时不写(走 CSS 令牌)。 */
export function stateTimingStyle(spec: MotionSpec | null): CSSProperties | undefined {
  if (!spec) return undefined;
  return {
    transitionDuration: `${spec.duration}s`,
    animationDuration: `${spec.duration}s`,
    transitionTimingFunction: `cubic-bezier(${spec.ease.join(",")})`,
  };
}

/** 外层样式:自定义时长 + 最小高度;都没有时返回 undefined(不产生空 style 属性)。 */
export function swapSurfaceStyle(spec: MotionSpec | null, minHeight: number | string | undefined): CSSProperties | undefined {
  const timing = stateTimingStyle(spec);
  const sized: CSSProperties | undefined = minHeight === undefined ? undefined : { minHeight: cssLength(minHeight) };
  return timing || sized ? { ...timing, ...sized } : undefined;
}

/** 静态 minHeight 与换值期间锁住的高度取大者;字符串长度交给 CSS max()。 */
export function heldMinHeight(minHeight: number | string | undefined, held: number | undefined): number | string | undefined {
  if (held === undefined) return minHeight;
  if (minHeight === undefined) return held;
  if (typeof minHeight === "number") return Math.max(minHeight, held);
  return `max(${held}px, ${minHeight})`;
}

function measureHeight(element: HTMLElement | null | undefined): number | undefined {
  const height = element?.getBoundingClientRect().height ?? 0;
  return height > 0 ? height : undefined;
}

export interface SwapPhaseState<K> {
  /** 当前应显示的 key:淡出期间仍是旧 key,换内容后才是新 key。 */
  displayed: K;
  phase: SwapPhase;
  /** 换值期间(out + in)锁住的外层高度(px);只有传了 holdRef 才会测量。 */
  heldHeight: number | undefined;
  /** 应渲染的内容:淡出期间定格在 `displayed` 最后一次(还是目标时)的内容,换上新 key 后才是最新内容。 */
  content: ReactNode;
}

/** 已换上的内容:`entering` = 正在淡入(in)。淡出不是存下来的状态,而是由「目标 ≠ 已换上」推出。 */
interface Shown<K> {
  key: K;
  entering: boolean;
}

type SetShown<K> = (update: Shown<K> | ((prev: Shown<K>) => Shown<K>)) => void;

/** 不 pending 时的计时器标识(与任何 key 都不相等)。 */
const IDLE: unique symbol = Symbol("swap-idle");

/** 淡入结束:仍是这一份内容时转 steady;之后又换过就不动。 */
function settleShown<K>(setShown: SetShown<K>, next: Shown<K>): void {
  setShown((prev) => (prev === next ? { key: next.key, entering: false } : prev));
}

/**
 * 计时:`armedFor` = pending 时「已换上的 key」,否则 IDLE。每一个 armedFor 值只排一个淡出计时器,
 * 到点换成**那一刻最新**的目标、开始淡入,同时排淡入计时器(不等下一次渲染)。
 * - 淡出途中目标再变(A→B→C):armedFor 不变,不重新计时,直接收敛到 C;
 * - 目标回到已换上的内容:armedFor 变 IDLE,淡出计时器作废;
 * - 到点换上的那一刻目标又变了(计时器与新数据在同一次渲染里落地):已换上的 key 变了、仍 pending,
 *   armedFor 随之变化,重新排一轮淡出 —— 只要「已换上 ≠ 目标」,就一定有计时器在跑。淡入计时器只认它换上的那一份内容
 * (之后又换过 / 被减少动态对齐过就不动),卸载时清掉。
 */
function useSwapTimers<K>(armedFor: K | typeof IDLE, latest: RefObject<K>, timing: StateMotion, setShown: SetShown<K>, onStart: () => void) {
  const { outMs, inMs } = timing;
  const enterTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(enterTimer.current), []);
  useEffect(() => {
    if (armedFor === IDLE) return undefined;
    onStart();
    const timer = window.setTimeout(() => {
      const next: Shown<K> = { key: latest.current, entering: true };
      setShown(next);
      window.clearTimeout(enterTimer.current);
      enterTimer.current = window.setTimeout(() => settleShown(setShown, next), inMs);
    }, outMs);
    return () => window.clearTimeout(timer);
  }, [armedFor, outMs, inMs, latest, setShown, onStart]);
}

/**
 * 「先出后入」序列:target 变化 → phase out(淡出旧内容)→ outMs 后换成最新 target、phase in → inMs 后 steady。
 *
 * 唯一机制:phase 不存 "out",而是每次渲染由 `target !== 已换上的内容` 推出;因此
 * - 任何打断序列都收敛到最新目标:只要目标与已换上的内容不同,就一定有一个淡出计时器在跑,到点换成最新目标;
 *   目标回到仍在显示的内容(A→B→A)时不再 pending,自然回到 in / steady,不会停在透明;
 * - 目标在淡出途中连续变化(loading→error→ready)不重新计时,不会因连发而一直停在透明;
 * - reduceMotion:不排计时器,同一次渲染就返回 target(无一帧旧内容),并把内部状态对齐,之后恢复动效也不补播。
 * - 内容定格:`content` 是当前目标的内容;淡出期间返回的仍是旧 key 最后一次的内容(宿主只按当前数据写内容,
 *   即使几个 key 共用同一个元素,新内容也不会在淡出层上提前出现),换上新 key 后才返回最新内容。
 * - holdRef:开始淡出时测量该元素高度并在 out + in 期间返回,调用方写成 min-height,换值时邻居不跳动。
 */
export function useSwapPhases<K>(target: K, content: ReactNode, timing: StateMotion, holdRef?: RefObject<HTMLElement | null>): SwapPhaseState<K> {
  const [shown, setShown] = useState<Shown<K>>({ key: target, entering: false });
  const [held, setHeld] = useState<number | undefined>(undefined);
  const latest = useRef(target);
  useLayoutEffect(() => {
    latest.current = target;
  });
  if (timing.reduceMotion && (shown.entering || !Object.is(shown.key, target))) setShown({ key: target, entering: false });
  const pending = !timing.reduceMotion && !Object.is(target, shown.key);
  const measure = useCallback(() => setHeld(measureHeight(holdRef?.current)), [holdRef]);
  useSwapTimers(pending ? shown.key : IDLE, latest, timing, setShown, measure);

  const frozen = useRef<ReactNode>(content);
  if (!pending) frozen.current = content;

  if (timing.reduceMotion) return { displayed: target, phase: "steady", heldHeight: undefined, content };
  return swapPhaseState(shown, pending, held, frozen.current);
}

/** 由已显示的键、是否待切换与锁高算出对外状态(淡出 → 淡入 → 稳定)。 */
function swapPhaseState<K>(shown: Shown<K>, pending: boolean, held: number | undefined, content: ReactNode): SwapPhaseState<K> {
  const phase: SwapPhase = pending ? "out" : shown.entering ? "in" : "steady";
  return { displayed: shown.key, phase, heldHeight: phase === "steady" ? undefined : held, content };
}

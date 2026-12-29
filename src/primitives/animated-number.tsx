"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";

import { formatNumber, inferDecimals } from "../format";
import { DURATION, EASE_OUT_PAPER } from "../motion";
import { MOTION_PRESETS, useEntryOnce, useMotion, type MotionProp, type MotionSpec } from "../motion-policy";
import { useMotionRuntime, type MotionRuntime } from "../motion-runtime-loader";

/**
 * 数字滚动(统计卡的主数字)。
 *
 * - **只在首次出现时滚**:客户端新挂载(数据到达、加载占位换成数字)时从 0 滚到目标值,等元素进入视口才开始
 *   (IntersectionObserver)。观察器在真实浏览器里一定会给初始回调(哪怕不可见);两帧内既没等到回调、`takeRecords()` 也取不到排队的记录,说明环境并不真正渲染
 *   (单测的 happy-dom / jsdom 定义了观察器却从不回调,或根本没有观察器)→ 直接画终值、不滚,宿主测试不必再包 `MotionPolicy level="none"`。
 *   之后的数据刷新直接显示新值;要每次变化都滚传 `animateUpdates`(从「当前显示的值」滚过去,打断进行中的滚动也不跳变)。
 * - **服务端渲染 + 水合**:首屏已经印着最终值,水合后不再滚(不会出现「终值 → 0 → 终值」的闪烁);之后的变化同上。
 * - 跟随 MotionPolicy(enter 类):级别 none / `motion="none"` / 系统减少动态 → 不滚;subtle 按比例缩短。
 * - 补间引擎(motion 的 `animate`)在异步的 `motion-runtime` 里:挂载时还没到位就直接画终值、不滚(不会出现「终值 → 0 → 终值」);
 *   到位后新挂载的数字照常滚。
 * - 读屏:外层 `role="img"` + `aria-label` 永远是最终值,滚动中的那层 `aria-hidden`,
 *   不会把中间帧一个个念出来;滚动结束后 DOM 文本也严格等于 `format(value)`。
 *
 * 逐帧用 state 驱动(不是直接改 textContent):`format` 换了也能立刻生效,React 也不会和
 * 外部改写的文本节点打架。一张卡一个 span,重渲染成本可以忽略。
 */
export interface AnimatedNumberProps {
  value: number;
  /** 把(可能带小数的)中间值格式化成文本;默认千分位,小数位沿用目标值(最多 2 位)。 */
  format?: (n: number) => string;
  /** 滚动时长(秒),默认 `DURATION.slow * 1.5` ≈ 0.6s(subtle 档 ×0.6);`0` 不滚。 */
  duration?: number;
  /** 之后每次 `value` 变化也滚动(默认 false:只有首次出现时滚,刷新直接显示新值)。 */
  animateUpdates?: boolean;
  /** 动效覆盖(enter 类):"none" 关闭,"subtle" 减弱,或预设名 / 局部 spec;缺省跟随 MotionPolicy。 */
  motion?: MotionProp;
  className?: string;
  testId?: string;
}

const DEFAULT_DURATION = DURATION.slow * 1.5;

/** 显式 duration 优先;motion 对象给了 duration 用它;否则默认时长按当前档位 enter 时长的比例缩放。 */
function tweenDuration(spec: MotionSpec | null, duration: number | undefined, motion: MotionProp | undefined): number {
  if (spec === null) return 0;
  if (duration !== undefined) return duration;
  if (typeof motion === "object" && motion !== null && typeof motion.duration === "number") return spec.duration;
  return DEFAULT_DURATION * (spec.duration / MOTION_PRESETS.default.enter.duration);
}

/** 等观察器初始回调的帧数:真实浏览器的初始回调在第一次渲染更新之后的任务里,等两帧足够;超过说明环境不渲染。 */
const SILENT_FRAMES = 2;

/** 过 `frames` 帧后调用 `run`(没有 rAF 的环境按 16ms 一帧);返回取消函数。 */
function afterFrames(frames: number, run: () => void): () => void {
  if (typeof requestAnimationFrame !== "function") {
    const timer = setTimeout(run, frames * 16);
    return () => clearTimeout(timer);
  }
  let left = frames;
  let id = 0;
  const tick = () => {
    left -= 1;
    if (left <= 0) run();
    else id = requestAnimationFrame(tick);
  };
  id = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(id);
}

interface VisibleWatch {
  /** 元素进入视口(只回调一次)。 */
  onVisible: () => void;
  /** 观察器一直没给初始回调,或环境没有观察器:不是真实渲染环境,别再等。 */
  onSilent: () => void;
}

/** 等元素进入视口;返回取消函数。 */
function whenVisible(element: Element, { onVisible, onSilent }: VisibleWatch): () => void {
  if (typeof IntersectionObserver === "undefined") {
    onSilent();
    return () => undefined;
  }
  let cancelWait: () => void = () => undefined;
  const handle = (entries: readonly IntersectionObserverEntry[]) => {
    cancelWait();
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    onVisible();
  };
  const observer = new IntersectionObserver(handle);
  cancelWait = afterFrames(SILENT_FRAMES, () => {
    // 初始回调是排队的任务,忙碌的首屏上可能还没轮到:先取走已排队的记录,有记录就按回调处理;一条都没有才算静默。
    const queued = observer.takeRecords();
    if (queued.length > 0) {
      handle(queued);
      return;
    }
    observer.disconnect();
    onSilent();
  });
  observer.observe(element);
  return () => {
    cancelWait();
    observer.disconnect();
  };
}

const noopSubscribe = () => () => undefined;

/** 服务端与水合那一次渲染为 false,客户端新挂载为 true。 */
function useClientRender(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

interface TweenState {
  /** 当前显示的数值(含滚动中间值),下一次滚动从这里出发。 */
  shown: number;
  /** 首次出现的滚动是否还没开始(只有它需要等可见)。 */
  pendingFirst: boolean;
}

interface TweenOptions {
  value: number;
  duration: number;
  /** 本次挂载是否算「首次出现」(`useEntryOnce`);`MotionEntryScope entry={false}` 之下为 false,首值直接显示终值。 */
  entry: boolean;
  animateUpdates: boolean;
  element: RefObject<HTMLSpanElement | null>;
  /** 补间函数;异步运行时还没到位时为 null(此时 `duration` 已是 0,不会用到)。 */
  animate: MotionRuntime["animate"] | null;
}

interface TweenRun {
  animate: MotionRuntime["animate"];
  state: TweenState;
  value: number;
  duration: number;
  setDisplay: (n: number) => void;
}

/** 从当前显示值滚到 value;返回停止函数。被打断的首次滚动留待下次继续(StrictMode 重跑 effect、值中途变化)。 */
function startTween({ animate, state, value, duration, setDisplay }: TweenRun): () => void {
  const first = state.pendingFirst;
  let done = false;
  const controls = animate(state.shown, value, {
    duration,
    ease: EASE_OUT_PAPER,
    onUpdate: (latest) => {
      state.shown = latest;
      setDisplay(latest);
    },
    onComplete: () => {
      done = true;
      state.pendingFirst = false;
      state.shown = value;
      setDisplay(value);
    },
  });
  return () => {
    controls.stop();
    if (first && !done) state.pendingFirst = true;
  };
}

/** 不滚,直接落到终值。 */
function jumpTo(state: TweenState, value: number, setDisplay: (n: number) => void): undefined {
  state.pendingFirst = false;
  state.shown = value;
  setDisplay(value);
  return undefined;
}

function useTweenedValue({ value, duration, entry, animateUpdates, element, animate }: TweenOptions): number {
  const clientMount = useClientRender();
  // 首帧锁存:客户端新挂载且有动效 → 从 0 起步等可见(环境不渲染时由观察等待兜底成终值);
  // 水合 / 无动效 / 入场作用域已关(同分区切页签重挂)→ 直接是终值。
  const [firstTween] = useState(() => clientMount && duration > 0 && entry);
  const [display, setDisplay] = useState(firstTween ? 0 : value);
  const tween = useRef<TweenState>({ shown: firstTween ? 0 : value, pendingFirst: firstTween });

  useEffect(() => {
    const state = tween.current;
    if (!animate || duration <= 0 || (!state.pendingFirst && !animateUpdates)) return jumpTo(state, value, setDisplay);
    const run: TweenRun = { animate, state, value, duration, setDisplay };
    if (!state.pendingFirst) return startTween(run);
    const target = element.current;
    if (!target) return jumpTo(state, value, setDisplay);
    let stopTween: (() => void) | undefined;
    const stopWatching = whenVisible(target, {
      onVisible: () => {
        stopTween = startTween(run);
      },
      onSilent: () => {
        jumpTo(state, value, setDisplay);
      },
    });
    return () => {
      stopWatching();
      stopTween?.();
    };
  }, [value, duration, animateUpdates, element, animate]);

  return duration <= 0 ? value : display;
}

export function AnimatedNumber({ value, format, duration, animateUpdates = false, motion, className = "", testId }: AnimatedNumberProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const spec = useMotion("enter", motion);
  const entry = useEntryOnce();
  const runtime = useMotionRuntime();
  // 运行时没到位 = 不滚(duration 0),直接画终值。
  const tween = runtime ? tweenDuration(spec, duration, motion) : 0;
  const shown = useTweenedValue({ value, duration: tween, entry, animateUpdates, element: ref, animate: runtime?.animate ?? null });
  const decimals = inferDecimals(value);
  const fmt = format ?? ((n: number) => formatNumber(n, { decimals }));
  const finalText = fmt(value);

  return (
    <span
      ref={ref}
      role="img"
      aria-label={finalText}
      className={`inline-block tabular-nums ${className}`.trim()}
      data-test-id={testId}
      data-value={value}
    >
      <span aria-hidden="true">{fmt(shown)}</span>
    </span>
  );
}

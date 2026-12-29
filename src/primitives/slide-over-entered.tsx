"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type AnimationEvent, type ReactNode, type RefObject } from "react";

import type { InitialFocusTarget } from "./focus-trap";

/**
 * SlideOver 的「入场结束」信号(`onEntered` / `useSlideOverEntered()` / `deferBody`)。
 *
 * - 入场结束 = 面板自己的入场关键帧 animationend,或兜底计时到点(入场时长 = 与退场同一个动效时长:`--duration-base`
 *   按 MotionPolicy 档位换算,`motion={{ duration }}` 直接用),先到者为准;
 * - 无动效(`motion="none"`、MotionPolicy 级别 none、系统减少动态)时打开即算入场结束,不等;
 * - 关闭(退场动画)期间保持上一次的结果:已挂的正文不撤回骨架;下一次打开重新等入场;
 * - 宿主单元测试经 `@easy-enterprise/ui/testing` 的 `setSlideOverDeferral(false)` 关掉等待,打开即入场结束(同步)。
 *
 * 宿主不要再按类名 `.easy-drawer-panel-enter*` / 关键帧名 `easyDrawerPanelIn(Right)` 嗅探:那是实现细节。
 */

/** 面板入场关键帧名(只认面板自己的,子元素冒泡上来的不算)。 */
const ENTER_KEYFRAMES: Record<"left" | "right", string> = { left: "easyDrawerPanelIn", right: "easyDrawerPanelInRight" };

/** `deferBody` 骨架的缺省最小高度。 */
export const SLIDE_OVER_DEFER_MIN_HEIGHT = "16rem";

let deferralEnabled = true;

/** 测试开关:false 时 SlideOver 打开即「入场结束」(`deferBody` 正文与打开同帧挂载、`onEntered` 在挂载 effect 里调用)。生产代码不要调用。 */
export function setSlideOverDeferral(enabled: boolean): void {
  deferralEnabled = enabled;
}

/** 复位 `setSlideOverDeferral`(回到等入场动画)。 */
export function resetSlideOverDeferral(): void {
  deferralEnabled = true;
}

const SlideOverEnteredContext = createContext<boolean>(true);

/**
 * 在 SlideOver 正文里读「入场动画是否已结束」:入场期间 false,之后 true(退场期间保持)。
 * 用来把重子树(大表格、权限矩阵、图表)推迟到入场之后;数据请求不要跟着推迟(打开时就开始取)。
 * 不在 SlideOver 里调用时恒为 true。
 */
export function useSlideOverEntered(): boolean {
  return useContext(SlideOverEnteredContext);
}

export function SlideOverEnteredProvider({ entered, children }: { entered: boolean; children: ReactNode }) {
  return <SlideOverEnteredContext.Provider value={entered}>{children}</SlideOverEnteredContext.Provider>;
}

export interface SlideOverEnter {
  /** 本次打开的入场已结束(关闭后保持上一次的结果)。 */
  entered: boolean;
  /** 挂在面板上(与退场的 onAnimationEnd 合并)。 */
  onEnterAnimationEnd: (event: AnimationEvent<HTMLDivElement>) => void;
}

/** 兜底计时在动画时长之外的余量(毫秒):animationend 正常先到,计时器只防事件丢失。 */
const ENTER_FALLBACK_MARGIN_MS = 50;

/** "0.2s" / "200ms" → 毫秒;无法解析为 0。 */
function parseCssTime(value: string): number {
  const text = value.trim();
  const number = Number.parseFloat(text);
  if (!Number.isFinite(number)) return 0;
  return text.endsWith("ms") ? number : number * 1000;
}

/** 面板实际的 animation-duration(宿主主题或 `motion={{ duration }}` 可能把它调长),取最长一段;读不到为 0。 */
function computedAnimationMs(panel: HTMLElement | null): number {
  if (!panel || typeof getComputedStyle !== "function") return 0;
  return Math.max(0, ...getComputedStyle(panel).animationDuration.split(",").map(parseCssTime));
}

/** 兜底时长 = max(动效时长 token, 面板计算出的动画时长) + 余量。 */
function enterFallbackMs(enterMs: number, panel: HTMLElement | null): number {
  return Math.ceil(Math.max(enterMs, computedAnimationMs(panel))) + ENTER_FALLBACK_MARGIN_MS;
}

export interface SlideOverEnterOptions {
  open: boolean;
  /** 退场动画还在播(面板仍挂着)。 */
  exiting: boolean;
  /** 入场时长 token(毫秒);`null` = 无动效,立即算入场。 */
  enterMs: number | null;
  side: "left" | "right";
  /** 面板节点(读计算出的动画时长);还没挂上为 null。 */
  panel: HTMLElement | null;
  onEntered: (() => void) | undefined;
}

/**
 * 本次打开是否已入场。只有面板完全卸载(退场播完)后才复位:退场途中重新打开时面板与正文都还在,
 * 保持「已入场」(不换回骨架、正文状态不丢)。每次打开调一次 `onEntered`。
 */
export function useSlideOverEnter({ open, exiting, enterMs, side, panel, onEntered }: SlideOverEnterOptions): SlideOverEnter {
  const immediate = enterMs === null || !deferralEnabled;
  const [done, setDone] = useState(false);
  // 渲染期复位(不在 effect 里同步 setState):面板已完全卸载才回到「未入场」,下一次打开重新等。
  if (done && !open && !exiting) setDone(false);
  const entered = immediate || done;
  const waiting = open && !entered;
  useEffect(() => {
    if (!waiting || enterMs === null) return undefined;
    // 兜底:animationend 丢失(后台标签页、样式被宿主覆盖、测试环境)时按动效时长到点。
    const timer = window.setTimeout(() => setDone(true), enterFallbackMs(enterMs, panel));
    return () => window.clearTimeout(timer);
  }, [waiting, enterMs, panel]);
  const keyframe = ENTER_KEYFRAMES[side];
  const onEnterAnimationEnd = useCallback(
    (event: AnimationEvent<HTMLDivElement>) => {
      if (!waiting || event.target !== event.currentTarget || event.animationName !== keyframe) return;
      setDone(true);
    },
    [waiting, keyframe],
  );
  useEnteredCallback(open, entered, onEntered);
  return { entered, onEnterAnimationEnd };
}

/** 每次打开、入场结束时调用一次 `onEntered`(取最新的回调,内联函数不重复触发)。 */
function useEnteredCallback(open: boolean, entered: boolean, onEntered: (() => void) | undefined): void {
  const callback = useRef(onEntered);
  const notified = useRef(false);
  useLayoutEffect(() => {
    callback.current = onEntered;
  });
  useEffect(() => {
    if (!open) {
      notified.current = false;
      return;
    }
    if (!entered || notified.current) return;
    notified.current = true;
    callback.current?.();
  }, [open, entered]);
}

/**
 * `initialFocusRef` 指向延后正文里的控件时:打开那一刻目标还没挂载,焦点陷阱退回面板本身;
 * 正文挂上(`ready`)后焦点若仍停在面板上(用户没有自己移走),移到目标。
 */
export function useDeferredInitialFocus(panel: HTMLElement | null, ready: boolean, target: RefObject<InitialFocusTarget | null> | undefined): void {
  useEffect(() => {
    if (!ready || !panel || !target) return;
    if (panel.ownerDocument.activeElement !== panel) return;
    target.current?.focus();
  }, [ready, panel, target]);
}

export type SlideOverDeferBody = boolean | { minHeight?: number | string };

/** `deferBody` 的骨架高度;不延后时为 null。 */
export function deferMinHeight(deferBody: SlideOverDeferBody | undefined): number | string | null {
  if (!deferBody) return null;
  return (deferBody === true ? undefined : deferBody.minHeight) ?? SLIDE_OVER_DEFER_MIN_HEIGHT;
}

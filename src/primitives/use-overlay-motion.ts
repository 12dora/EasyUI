"use client";

import { useCallback, useEffect, useState, type CSSProperties, type SyntheticEvent } from "react";

import {
  MOTION_SUBTLE_FACTOR,
  useInsideMotionPolicy,
  useMotion,
  useMotionDomLevel,
  type MotionDomLevel,
  type MotionProp,
} from "../motion-policy";
import { readDocumentLevel } from "../motion-dom-level";

/**
 * 浮层(Dialog / PopoverSurface / Toaster / 手机抽屉 / SlideOver)共用的动效解析。
 *
 * - `animated=false`(级别 none、`motion="none"` 或系统减少动态):关闭时立即卸载,不等退场。
 * - `domLevel`:写在浮层根节点的 `data-easy-motion` 上 —— portal 挂在 body 下,不在 MotionPolicy
 *   的包裹节点里,motion-levels.css 只能从这里拿到档位(嵌套的局部 Policy 也因此生效)。
 *   浮层不在任何 Policy 里(如根布局的全局 Toaster)且没传 `motion` 级别名时为 undefined:
 *   不写标记,CSS 跟随 `<html>` 镜像,JS 计时在渲染时读同一个镜像。
 * - `style`:`motion={{ duration }}` 时写 `--easy-motion-duration`,浮层类优先读它。
 * - `exitMs(cssSeconds)`:退场兜底计时 = 该段 CSS 的默认时长按档位换算(subtle ×0.6;对象 duration 直接用),
 *   正常情况下由 animationend 提前结束,计时器只防事件丢失(后台标签页、样式被覆盖)。
 */
export interface OverlayMotion {
  animated: boolean;
  domLevel: MotionDomLevel | undefined;
  style: CSSProperties | undefined;
  exitMs: (cssSeconds: number) => number | null;
}

/** 浮层根节点的标记:无动效恒为 none;不在 Policy 里(且没传级别名)不写,跟随 <html>。 */
function overlayDomLevel(animated: boolean, scoped: boolean, level: MotionDomLevel): MotionDomLevel | undefined {
  if (!animated) return "none";
  return scoped ? level : undefined;
}

/** 对象形式 motion 的 duration(秒);其余写法为 null。 */
function customDuration(prop: MotionProp | undefined): number | null {
  if (typeof prop !== "object" || prop === null) return null;
  return typeof prop.duration === "number" ? prop.duration : null;
}

/** 退场兜底毫秒数:无动效 null;对象 duration 直接用;否则 CSS 默认时长按档位换算。 */
function overlayExitMs(cssSeconds: number, animated: boolean, custom: number | null, level: MotionDomLevel): number | null {
  if (!animated) return null;
  if (custom !== null) return Math.round(custom * 1000);
  const factor = level === "subtle" ? MOTION_SUBTLE_FACTOR : 1;
  return Math.round(cssSeconds * factor * 1000);
}

export function useOverlayMotion(prop?: MotionProp): OverlayMotion {
  const spec = useMotion("exit", prop);
  const contextLevel = useMotionDomLevel(prop);
  const scoped = useInsideMotionPolicy() || typeof prop === "string";
  const level = scoped ? contextLevel : (readDocumentLevel() ?? contextLevel);
  const animated = spec !== null && level !== "none";
  const domLevel = overlayDomLevel(animated, scoped, level);
  const custom = customDuration(prop);
  const style = custom === null ? undefined : ({ "--easy-motion-duration": `${custom}s` } as CSSProperties);
  const exitMs = useCallback((cssSeconds: number) => overlayExitMs(cssSeconds, animated, custom, level), [animated, custom, level]);
  return { animated, domLevel, style, exitMs };
}

/** 只认浮层节点自己的退场动画结束,子元素(角标弹跳等)冒泡上来的不算。 */
type AnimationEndLike = SyntheticEvent<Element, Event> & { animationName?: string };

export interface ExitPresenceOptions {
  /**
   * 只认这个(些)关键帧名的 animationend 作为退场结束:节点上有入场 / 退场两段动画时,
   * 迟到的入场事件不会提前结束退场。不给时认节点自己的任何 animationend。
   */
  exitAnimation?: string | readonly string[];
}

export interface ExitPresence {
  /** 应当渲染(打开中或退场中)。 */
  present: boolean;
  /** 退场中:换退场类、禁用交互。 */
  exiting: boolean;
  /** 挂在承载最长退场动画的节点上(onAnimationEnd)。 */
  onExitAnimationEnd: (event: AnimationEndLike) => void;
}

/**
 * 打开 / 关闭的在场状态:关闭后保留到退场动画结束(animationend)或兜底计时到点;
 * `exitMs === null`(无动效)时在关闭的同一次渲染里卸载 —— 隐形的浮层不能继续占着焦点与滚动锁。
 */
export function useExitPresence(open: boolean, exitMs: number | null, options: ExitPresenceOptions = {}): ExitPresence {
  const { exitAnimation } = options;
  const [retained, setRetained] = useState(open);
  const [lastOpen, setLastOpen] = useState(open);
  // 渲染期按 open 的变化调整状态(React 文档的「随 props 调整 state」写法),不在 effect 里同步 setState。
  if (lastOpen !== open) {
    setLastOpen(open);
    setRetained(open || exitMs !== null);
  }
  const exiting = !open && retained;
  useEffect(() => {
    if (!exiting) return;
    if (exitMs === null) {
      // 退场途中切到无动效(档位 / 系统设置变化):立即结束。
      const t = window.setTimeout(() => setRetained(false), 0);
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(() => setRetained(false), exitMs);
    return () => window.clearTimeout(t);
  }, [exiting, exitMs]);
  const onExitAnimationEnd = useCallback(
    (event: AnimationEndLike) => {
      if (!exiting || event.target !== event.currentTarget) return;
      if (exitAnimation !== undefined && !matchesAnimation(event.animationName, exitAnimation)) return;
      setRetained(false);
    },
    [exiting, exitAnimation],
  );
  return { present: open || retained, exiting, onExitAnimationEnd };
}

function matchesAnimation(name: string | undefined, expected: string | readonly string[]): boolean {
  if (name === undefined) return false;
  return typeof expected === "string" ? name === expected : expected.includes(name);
}

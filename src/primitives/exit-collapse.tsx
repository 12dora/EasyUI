"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { useMotion, type MotionProp } from "../motion-policy";
import { CollapseReveal } from "./collapse-reveal";

/**
 * 收起时长:解析 exit 档(跟随 motion 覆盖与 MotionPolicy),同一个时长同时交给 CollapseReveal 与通知计时,
 * 两边永远一致;none / 减少动效 → 不动画、下一拍即通知。
 */
export function useExitCollapseMotion(motion: MotionProp | undefined): { exitMs: number; collapseMotion: MotionProp } {
  const spec = useMotion("exit", motion);
  if (spec === null) return { exitMs: 0, collapseMotion: "none" };
  return { exitMs: Math.round(spec.duration * 1000), collapseMotion: { duration: spec.duration, ease: spec.ease } };
}

/** exiting 变 true 后等收起动画结束再通知宿主移除;退场途中宿主重渲染不重置计时。 */
export function useExitNotice(exiting: boolean | undefined, onExited: (() => void) | undefined, exitMs: number): void {
  const callback = useRef(onExited);
  useEffect(() => {
    callback.current = onExited;
  }, [onExited]);
  useEffect(() => {
    if (!exiting) return;
    const timer = window.setTimeout(() => callback.current?.(), exitMs);
    return () => window.clearTimeout(timer);
  }, [exiting, exitMs]);
}

export interface ExitCollapseProps {
  /** 置 true 时整块收起(高度 → 0 + 淡出,CollapseReveal),结束后调 `onExited`。 */
  exiting: boolean | undefined;
  onExited?: () => void;
  /** 动效覆盖;缺省跟随 MotionPolicy。 */
  motion?: MotionProp;
  /** 收起容器的类(容器 overflow:hidden;需要外扩悬停底色时给负外边距,内层用 innerClassName 补回)。 */
  className?: string;
  innerClassName?: string;
  /** 收起容器的 `data-test-id`。 */
  testId?: string;
  children: ReactNode;
}

/**
 * 行级退场收起:ListRow 与通知列表等「一行一块」的列表共用。始终挂载(keepMounted),
 * 所以 `exiting` 从缺省直接变 true 也有收起动画;配合 `usePresenceList` 使用。
 */
export function ExitCollapse({ exiting, onExited, motion, className, innerClassName, testId, children }: ExitCollapseProps) {
  const { exitMs, collapseMotion } = useExitCollapseMotion(motion);
  useExitNotice(exiting, onExited, exitMs);
  return (
    <CollapseReveal open={exiting !== true} keepMounted motion={collapseMotion} className={className} testId={testId}>
      {innerClassName ? <div className={innerClassName}>{children}</div> : children}
    </CollapseReveal>
  );
}

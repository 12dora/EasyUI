"use client";

import { useEffect, useLayoutEffect, useState, type RefObject } from "react";

/** 一段在轨道上的几何与色调;几何单位为轨道宽度的百分比,`key` 是段的身份(与 React key 一致)。 */
export interface FlipSegment {
  key: string;
  tone: string;
  start: number;
  width: number;
}

/** 各段(按顺序,宽度为百分比)→ 依次排布的几何。 */
export function flipSegments(segments: ReadonlyArray<{ key: string; tone: string; width: number }>): FlipSegment[] {
  let start = 0;
  return segments.map((segment) => {
    const placed = { ...segment, start };
    start += segment.width;
    return placed;
  });
}

function round(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/**
 * 反向变换:段已按新几何布局,把它先「拉回」旧几何(左缘对齐、按旧宽缩放),下一帧过渡到恒等 —— 只动 transform。
 * 新宽为 0 时没有可见内容(旧的视觉由退场层收起),无需补间。
 */
export function flipTransform(from: FlipSegment | undefined, to: FlipSegment): string {
  if (!from || to.width <= 0 || (from.start === to.start && from.width === to.width)) return "scaleX(1)";
  const shift = ((from.start - to.start) / to.width) * 100;
  return `translateX(${round(shift)}%) scaleX(${round(from.width / to.width)})`;
}

/** 退场层:`collapsing` = 已过反向变换那一帧(或上一轮就在收起),可以(继续)过渡到 scaleX(0)。 */
export interface FlipGhost extends FlipSegment {
  collapsing: boolean;
}

interface FlipState {
  signature: string;
  segments: readonly FlipSegment[];
  /** 补间的那一帧:旧几何(按 key 查);否则 null。 */
  from: ReadonlyMap<string, FlipSegment> | null;
  /** 新几何里消失 / 缩到 0 的段:留一层可画的退场层收起到 0。 */
  ghosts: readonly FlipGhost[];
  tweened: boolean;
}

export interface SegmentFlip {
  from: ReadonlyMap<string, FlipSegment> | null;
  ghosts: readonly FlipGhost[];
  /** 至少补间过一次:之后的过渡规格取 state 档,不再是首次生长的 enter 档。 */
  tweened: boolean;
}

function signatureOf(segments: readonly FlipSegment[]): string {
  return segments.map((s) => `${s.key}:${s.start}/${s.width}`).join("|");
}

/** 旧段里「有宽度、新几何里没有或已为 0」的:需要退场层。 */
function vanishedSegments(previous: readonly FlipSegment[], next: readonly FlipSegment[]): FlipGhost[] {
  return previous
    .filter((old) => old.width > 0 && !next.some((now) => now.key === old.key && now.width > 0))
    .map((old) => ({ ...old, collapsing: false }));
}

/** 还在收起的退场层按 key 合并进新一轮:没回到可见的继续收起(不重置、不消失),回来的交给真实段。 */
function mergeGhosts(carried: readonly FlipGhost[], previous: readonly FlipSegment[], next: readonly FlipSegment[]): FlipGhost[] {
  const stillGone = carried.filter((ghost) => !next.some((now) => now.key === ghost.key && now.width > 0)).map((ghost) => ({ ...ghost, collapsing: true }));
  return [...stillGone, ...vanishedSegments(previous, next)];
}

/**
 * 数值变化后的补间:几何变了就在同一次渲染里按 key 记下旧几何(此帧画反向变换),
 * 布局副作用里强制样式计算后清掉它(同一帧、绘制前),新的恒等变换才有过渡起点。
 * 消失 / 缩到 0 的段留退场层(连续更新时按 key 合并,仍在收起的不重置),最后一次变化的 `durationMs` 后移除。`enabled=false`(无动效)时直接落到新几何。
 */
export function useSegmentFlip(segments: readonly FlipSegment[], enabled: boolean, track: RefObject<HTMLElement | null>, durationMs: number): SegmentFlip {
  const signature = signatureOf(segments);
  const [state, setState] = useState<FlipState>({ signature, segments, from: null, ghosts: [], tweened: false });
  if (state.signature !== signature) {
    setState({
      signature,
      segments,
      from: enabled ? new Map(state.segments.map((s) => [s.key, s])) : null,
      ghosts: enabled ? mergeGhosts(state.ghosts, state.segments, segments) : [],
      tweened: state.tweened || enabled,
    });
  }
  const flipping = state.from !== null;
  const hasGhosts = state.ghosts.length > 0;
  useLayoutEffect(() => {
    if (!flipping) return;
    void track.current?.getBoundingClientRect();
    setState((current) => (current.from ? { ...current, from: null, ghosts: current.ghosts.map((ghost) => ({ ...ghost, collapsing: true })) } : current));
  }, [flipping, track]);
  useEffect(() => {
    if (!hasGhosts || flipping) return;
    const timer = window.setTimeout(() => setState((current) => (current.from ? current : { ...current, ghosts: [] })), durationMs + 40);
    return () => window.clearTimeout(timer);
  }, [hasGhosts, flipping, durationMs, signature]);
  return { from: state.from, ghosts: state.ghosts, tweened: state.tweened };
}

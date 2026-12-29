"use client";

import { useCallback, useMemo, useState } from "react";

import { useElementSize } from "../primitives/use-element-size";
import { FALLBACK_WIDTH } from "./geometry";

/** 图容器 callback ref;返回函数时是 React 19 的 ref 清理。 */
export type ChartRef = (node: HTMLDivElement | null) => void | (() => void);

const FALLBACK_SIZE = { width: FALLBACK_WIDTH, height: 0 } as const;

/**
 * 图容器的 CSS 像素宽度,让 SVG 坐标系与它 1:1(`viewBox="0 0 宽 高"`)。
 * 量尺寸统一走 `useElementSize`(callback ref 把元素存进 state);SSR / 首帧 / 量到 0 时返回 `FALLBACK_WIDTH`。
 */
export function useChartWidth(): [ChartRef, number] {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const { width } = useElementSize(node, { fallback: FALLBACK_SIZE });
  const ref = useCallback<ChartRef>((next) => {
    setNode(next);
  }, []);
  return [ref, width > 0 ? width : FALLBACK_WIDTH];
}

/** 合并多个 callback ref,保留各自的 React 19 清理函数。 */
function mergeChartRefs(...refs: readonly (ChartRef | undefined)[]): ChartRef {
  return (node) => {
    const cleanups: (() => void)[] = [];
    for (const ref of refs) {
      const result = ref?.(node);
      if (typeof result === "function") cleanups.push(result);
    }
    if (cleanups.length === 0) return undefined;
    return () => {
      for (const cleanup of cleanups) cleanup();
    };
  };
}

/**
 * 稳定合并两枚 callback ref。不要在 render 里直接 `mergeChartRefs(...)`:
 * 每次悬停 setState 都会换新 ref,React 会反复拆装容器 ref、重新量宽。
 */
export function useMergedChartRefs(a: ChartRef, b: ChartRef): ChartRef {
  return useMemo(() => mergeChartRefs(a, b), [a, b]);
}

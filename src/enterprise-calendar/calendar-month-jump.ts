"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { usePrefersReducedMotion } from "../primitives/use-prefers-reduced-motion";

/** 跳到月份后描边保留的时长。 */
export const MONTH_MARK_MS = 1600;

/** 从放假安排跳到某个月:把那张月卡滚进视野(系统减少动态时直接跳),并短暂描边;返回正描边的月份。 */
export function useMonthJump(root: RefObject<HTMLElement | null>): { marked: number | null; jump: (month: number) => void } {
  const reduced = usePrefersReducedMotion();
  const [marked, setMarked] = useState<number | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const jump = useCallback(
    (month: number) => {
      root.current?.querySelector(`[data-part="calendar-month"][data-month="${month}"]`)?.scrollIntoView?.({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
      window.clearTimeout(timer.current);
      setMarked(month);
      timer.current = window.setTimeout(() => setMarked(null), MONTH_MARK_MS);
    },
    [root, reduced],
  );
  return { marked, jump };
}

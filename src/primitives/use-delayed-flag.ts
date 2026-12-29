"use client";

import { useEffect, useState } from "react";

/** `useDelayedFlag` 的缺省延迟(毫秒);与骨架缺省延迟同值,快速返回的加载不闪。 */
export const DELAYED_FLAG_DEFAULT_MS = 200;

/**
 * 「`active` 持续为真超过 `delayMs` 才为真」的延迟标志:
 *
 * - `active` 为假 → 立即 false,并清掉未到点的定时器;
 * - `active` 为真 → 过了 `delayMs` 才变 true;中途翻回假再翻真,重新计时;
 * - `delayMs <= 0` → `active` 为真时立即 true(同一渲染,不闪)。
 *
 * 用途:骨架 / Spin 防闪烁(缺省 200ms),以及「仍在加载」提示(自行传 3000 等,文案由宿主给)。
 * 它是库里唯一的「延迟出现」机制:`Skeleton` / `DataRegion` 的骨架门和慢加载提示都走它。
 */
export function useDelayedFlag(active: boolean, delayMs: number = DELAYED_FLAG_DEFAULT_MS): boolean {
  const [elapsed, setElapsed] = useState(false);
  useEffect(() => {
    if (!active || delayMs <= 0) return undefined;
    const timer = window.setTimeout(() => setElapsed(true), delayMs);
    return () => {
      window.clearTimeout(timer);
      setElapsed(false);
    };
  }, [active, delayMs]);
  return active && (delayMs <= 0 || elapsed);
}

"use client";

import { useEffect, useMemo, useRef } from "react";

export interface LatestLoad {
  /** 开始新一轮加载:上一轮立即作废。返回的 signal 被 abort = 这一轮已过期,结果不许落地。 */
  begin(): AbortSignal;
  /** 作废当前这一轮(不开新的)。 */
  cancel(): void;
}

/**
 * 「只认最新一轮」的加载守卫:新一轮 `begin()` 或卸载都会让在飞的那轮过期。
 * 调用方在每个 `await` 之后检查 `signal.aborted`,过期就不再 setState / toast。
 */
export function useLatestLoad(): LatestLoad {
  const current = useRef<AbortController | null>(null);
  const latest = useMemo<LatestLoad>(
    () => ({
      begin() {
        current.current?.abort();
        const next = new AbortController();
        current.current = next;
        return next.signal;
      },
      cancel() {
        current.current?.abort();
        current.current = null;
      },
    }),
    [],
  );
  useEffect(() => latest.cancel, [latest]);
  return latest;
}

"use client";

import { useEffect, useRef } from "react";

/**
 * 页面可见时每 `intervalMs` 调一次 `tick`;标签页隐藏即停表,回到可见立刻补一次并重新计时。
 * `enabled` 为 false 时什么都不做。`tick` 用最新引用,换它不会重置计时。
 */
export function useVisiblePolling(tick: () => void, intervalMs: number, enabled: boolean): void {
  const latest = useRef(tick);
  useEffect(() => {
    latest.current = tick;
  });
  useEffect(() => {
    if (!enabled) return undefined;
    let timer: number | undefined;
    const stop = () => {
      if (timer !== undefined) window.clearInterval(timer);
      timer = undefined;
    };
    const run = () => {
      stop();
      timer = window.setInterval(() => latest.current(), intervalMs);
    };
    const onVisibility = () => {
      if (document.hidden) {
        stop();
        return;
      }
      latest.current();
      run();
    };
    if (!document.hidden) run();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled, intervalMs]);
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * 一次性行类的 key 集合(入场 `eui-row-enter`、状态闪烁 `eui-row-flash` 共用):
 * `add` 打上,动画播完(animationend → `finish`)或兜底计时到点摘掉。计时器按 key 管理,中途重渲染不重置。
 */
export interface TransientKeys {
  keys: ReadonlySet<string>;
  add: (keys: readonly string[]) => void;
  finish: (key: string) => void;
}

const NONE: ReadonlySet<string> = new Set();

function useFallbackTimers(keys: ReadonlySet<string>, fallbackMs: number, finish: (key: string) => void): void {
  const timers = useRef(new Map<string, number>());
  useEffect(() => {
    const active = timers.current;
    for (const [key, timer] of active) {
      if (keys.has(key)) continue;
      window.clearTimeout(timer);
      active.delete(key);
    }
    for (const key of keys) {
      if (!active.has(key)) active.set(key, window.setTimeout(() => finish(key), fallbackMs));
    }
  }, [keys, fallbackMs, finish]);
  useEffect(() => {
    const active = timers.current;
    return () => {
      for (const timer of active.values()) window.clearTimeout(timer);
      active.clear();
    };
  }, []);
}

export function useTransientKeys(fallbackMs: number): TransientKeys {
  const [keys, setKeys] = useState<ReadonlySet<string>>(NONE);
  const add = useCallback((next: readonly string[]) => {
    if (next.length === 0) return;
    setKeys((prev) => new Set([...prev, ...next]));
  }, []);
  const finish = useCallback((key: string) => {
    setKeys((prev) => {
      if (!prev.has(key)) return prev;
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  }, []);
  useFallbackTimers(keys, fallbackMs, finish);
  return useMemo(() => ({ keys, add, finish }), [keys, add, finish]);
}

/** 关掉时给的空集合(类从不打上)。 */
export const NO_TRANSIENT_KEYS: ReadonlySet<string> = NONE;

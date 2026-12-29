"use client";

import { useLayoutEffect, useMemo, useRef } from "react";

import { NO_TRANSIENT_KEYS, useTransientKeys, type TransientKeys } from "./row-motion-transient";

/**
 * 状态闪烁(`RowMotionOptions.flash`):`flash(record)` 是行的「状态签名」(如 `(row) => row.status`),
 * 同一行(key 不变)的签名与上一次提交不同(`Object.is`)就打上 `eui-row-flash`,底色从信息浅底褪回原色一次。
 * 新出现的行不闪(入场负责),首批数据不闪;`enabled` 为 false(未给 / 动效 none / 系统减少动态)时只更新基线。
 */
export const ROW_FLASH_CLASS = "eui-row-flash";
export const ROW_FLASH_ANIMATION = "eui-row-flash";

function changedKeys(previous: ReadonlyMap<string, unknown>, next: ReadonlyMap<string, unknown>): string[] {
  const changed: string[] = [];
  for (const [key, signature] of next) {
    if (previous.has(key) && !Object.is(previous.get(key), signature)) changed.push(key);
  }
  return changed;
}

export interface RowFlashArgs<T> {
  rows: readonly T[];
  keyOf: (record: T) => string;
  signatureOf: ((record: T) => unknown) | undefined;
  enabled: boolean;
  fallbackMs: number;
}

export function useRowFlash<T>({ rows, keyOf, signatureOf, enabled, fallbackMs }: RowFlashArgs<T>): TransientKeys {
  const seen = useRef<Map<string, unknown> | null>(null);
  const transient = useTransientKeys(fallbackMs);
  const { add } = transient;
  useLayoutEffect(() => {
    if (!signatureOf) {
      seen.current = null;
      return;
    }
    const next = new Map(rows.map((row) => [keyOf(row), signatureOf(row)] as const));
    const previous = seen.current;
    seen.current = next;
    if (previous && enabled) add(changedKeys(previous, next));
  }, [rows, keyOf, signatureOf, enabled, add]);
  const on = enabled && signatureOf !== undefined;
  return useMemo(() => (on ? transient : { ...transient, keys: NO_TRANSIENT_KEYS }), [on, transient]);
}

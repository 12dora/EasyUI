"use client";

import { useLayoutEffect, useMemo, useRef } from "react";

import { NO_TRANSIENT_KEYS, useTransientKeys, type TransientKeys } from "./row-motion-transient";

/**
 * 行入场(`RowMotionOptions.enter`):基线是**第一个非空列表**(空表 → 首批数据不算新增);
 * 之后新出现的 key 打上 `eui-row-enter`,播完一次(animationend `eui-row-enter`,或兜底计时)摘掉。
 * 与上一个非空列表没有任何共同 key 的新列表、以及多行列表整个清空,是整页替换(翻页 / 换筛选 / 宿主翻页时先置空),
 * 不播(`isListReplacement`,退场同一判定)。
 * `enabled` 为 false(关闭 / 动效 none / 系统减少动态)时从不打类,但照常更新基线。
 * layout effect 里更新,新行首帧就带类,不闪一帧。
 */
export const ROW_ENTER_CLASS = "eui-row-enter";
/** 行入场 keyframes(table.css)。 */
export const ROW_ENTER_ANIMATION = "eui-row-enter";

/**
 * 整页替换 = 入场与退场都不播。`previous` 是上一个**非空**列表(基线;空列表不当基线,所以
 * `[a,b,c] → [] → [d,e,f]` 的第二步仍与 `[a,b,c]` 比较):
 * - 新列表与基线没有任何共同 key(翻页 / 换筛选);
 * - 多行列表整个清空(宿主翻页时先把数据置空、筛选无结果)。只剩一行被删空不算,照常播退场。
 */
export function isListReplacement(previous: readonly string[] | ReadonlySet<string>, keys: readonly string[]): boolean {
  const seen = previous instanceof Set ? previous : new Set(previous as readonly string[]);
  if (seen.size === 0) return false;
  if (keys.length === 0) return seen.size > 1;
  return keys.every((key) => !seen.has(key));
}

/** 相对上一列表新增的 key;整页替换或尚无基线时为空。 */
function freshKeys(previous: ReadonlySet<string> | null, keys: readonly string[]): string[] {
  if (!previous || isListReplacement(previous, keys)) return [];
  return keys.filter((key) => !previous.has(key));
}

export function useRowEnter(keys: readonly string[], enabled: boolean, fallbackMs: number): TransientKeys {
  const seen = useRef<Set<string> | null>(null);
  const transient = useTransientKeys(fallbackMs);
  const { add } = transient;
  useLayoutEffect(() => {
    const fresh = freshKeys(seen.current, keys);
    // 只记当前列表:删掉后又加回来的行照常入场;空列表不当基线。
    if (keys.length > 0) seen.current = new Set(keys);
    if (enabled) add(fresh);
  }, [keys, enabled, add]);
  return useMemo(() => (enabled ? transient : { ...transient, keys: NO_TRANSIENT_KEYS }), [enabled, transient]);
}

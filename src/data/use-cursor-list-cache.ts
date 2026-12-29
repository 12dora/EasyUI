"use client";

import { useCallback, useEffect, useRef } from "react";

import { asyncDataGeneration, readAsyncData, subscribeAsyncData, writeAsyncData, type AsyncDataEvent } from "./async-data-cache";
import type { CursorListStore, CursorPage } from "./use-cursor-list-store";

/** 缓存里存的第一页:只留三项,宿主 `load` 返回的额外字段不进缓存。 */
function firstPageOf<T, C>(page: CursorPage<T, C>): CursorPage<T, C> {
  return { items: page.items, nextCursor: page.nextCursor, total: page.total };
}

/** 把缓存的第一页铺进列表(条目 / 游标 / 总数);调用前列表已清空或已作废在途请求。 */
export function seedFromCache<T, C>(store: CursorListStore<T, C>, cacheKey: string | undefined): boolean {
  const cached = cacheKey === undefined ? undefined : readAsyncData<CursorPage<T, C>>(cacheKey);
  if (!cached) return false;
  store.restoreFirstPage(cached);
  return true;
}

/**
 * 回第一页并把成功的结果写进 `useAsyncData` 同一份缓存(同一个上限与失效规则)。
 * 起飞时记下这个键的代号:期间被清空 / 失效过的结果不再写回,与 `useAsyncData` 一致。
 */
export function useCachedFirstPage<T, C>(store: CursorListStore<T, C>, cacheKey: string | undefined): () => Promise<void> {
  return useCallback(async () => {
    const startedAt = cacheKey === undefined ? 0 : asyncDataGeneration(cacheKey);
    const outcome = await store.refresh();
    if (cacheKey !== undefined && outcome.status === "ok") writeAsyncData(cacheKey, firstPageOf(outcome.page), startedAt);
  }, [store, cacheKey]);
}

/**
 * 失效事件要不要让失败态的列表回第一页(与 `useAsyncData` 的 `retriesAfterFailure` 同一口径):
 * 没有条目可画的失败态不重取(调用方常在读取失败时顺手失效本资源,否则成了「失败 → 失效 → 重取 → 失败」死循环);
 * 「保留旧条目 + 亮错误」的失败态每次失败后只重取一次,直到成功。
 */
function invalidationRetries<T, C>(store: CursorListStore<T, C>, retried: { current: boolean }): boolean {
  const { error, items } = store.getState();
  if (!error) return true;
  if (items.length === 0 || retried.current) return false;
  retried.current = true;
  return true;
}

/**
 * 跟随缓存事件(只在带 `cacheKey` 且启用时订阅):
 * - 前缀命中的 `invalidateAsyncData`:回第一页,旧条目留在画面上直到新页落地(不闪空);
 * - 同键写穿 `replaceAsyncData`:画写入的第一页,`refetch` 不为 false 时再复查;
 * - 整份清空(换人 / 登出):立即丢掉条目,`refetch` 为真时按新身份重拉。
 * 返回「重新给失效重取一次机会」的函数:手动刷新是用户意图,无论刷新成败都应调用(与 `useAsyncData.reload` 一致)。
 */
export function useCursorCacheEvents<T, C>(store: CursorListStore<T, C>, cacheKey: string | undefined, enabled: boolean, refreshFirst: () => Promise<void>): () => void {
  const retriedRef = useRef(false);
  const rearm = useCallback(() => {
    retriedRef.current = false;
  }, []);
  const latest = useRef(refreshFirst);
  useEffect(() => {
    latest.current = refreshFirst;
  });
  useEffect(() => {
    if (!enabled || cacheKey === undefined) return undefined;
    const retried = retriedRef;
    retried.current = false;
    // 任何一次成功(含手动 refresh)都重新给失效重取一次机会。
    const unwatch = store.subscribe(() => {
      const { error, loading } = store.getState();
      if (!error && !loading) retried.current = false;
    });
    const unsubscribe = subscribeAsyncData((event: AsyncDataEvent) => {
      if (event.kind === "invalidate") {
        if (cacheKey.startsWith(event.prefix) && invalidationRetries(store, retried)) void latest.current();
        return;
      }
      if (event.kind === "clear") {
        store.reset();
        if (event.refetch) void latest.current();
        return;
      }
      if (event.key !== cacheKey) return;
      const written = readAsyncData<CursorPage<T, C>>(cacheKey);
      if (written) store.replaceFirstPage(written);
      else store.invalidate();
      if (event.refetch) void latest.current();
    });
    return () => {
      unwatch();
      unsubscribe();
    };
  }, [store, cacheKey, enabled]);
  return rearm;
}

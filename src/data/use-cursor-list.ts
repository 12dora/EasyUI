"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { seedFromCache, useCachedFirstPage, useCursorCacheEvents } from "./use-cursor-list-cache";
import { CursorListStore, initialCursorListState, type CursorListState, type CursorPage } from "./use-cursor-list-store";

export type { CursorPage, CursorListState } from "./use-cursor-list-store";

/** 水合那一帧必须与服务端一致,缓存在提交阶段(绘制前)再补上;服务端上 effect 不执行。 */
const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export interface CursorListOptions<T, C = string> {
  /** 取一页;`cursor` 为 null 即第一页。列表回到第一页 / 卸载时 `signal` 中止。总读最新的函数,不必 memo。 */
  load: (cursor: C | null, context: { signal: AbortSignal }) => Promise<CursorPage<T, C>>;
  /** 去重键:后一页里已显示过的条目丢弃。 */
  getKey: (item: T) => string;
  /** 换了它(筛选条件、账号…)就清空并重拉第一页(`enabled: false` 时只清空、不自动拉);缺省只在挂载时拉一次。 */
  resetKey?: string | number;
  /** false 时不自动拉第一页(手动 `refresh()` 仍可用)。默认 true。 */
  enabled?: boolean;
  /**
   * 第一页的缓存键,与 `useAsyncData` 的 `key` 同一份缓存(同一个条目上限与失效规则):
   * 挂载 / 换键时有缓存就先画缓存的第一页再后台复查(旧条目保留到新页落地);成功的第一页写回缓存。
   * `invalidateAsyncData(前缀)` 命中此键时回第一页并保留当前条目(不闪空);登出 / 换人的整份清空会丢掉条目。
   * 键须包含决定内容的全部条件(筛选、账号…);只改 `resetKey`、键不变时照旧清空重拉,不读缓存。
   * 后续页不进缓存。
   */
  cacheKey?: string;
}

export interface CursorList<T, C = string> extends CursorListState<T, C> {
  /** 还有下一页(`nextCursor !== null`)。 */
  hasMore: boolean;
  /**
   * 回到第一页;旧条目保留到新页落地,失败也保留(同时置 `error`,宿主可带着旧条目提示失败)。
   * 失败后不想再露出上一轮的条目:重试用 `reset()`。
   */
  refresh: () => Promise<void>;
  /** 接下一页;没有更多 / 正在加载时什么也不做。失败只置 `loadMoreFailed`,不 reject。 */
  loadMore: () => Promise<void>;
  /** 清空并重拉第一页;重拉失败列表保持为空(`error` 为 true)。第一页失败后的「重试」用它,不会露出上一轮的条目。 */
  reset: () => Promise<void>;
}

/**
 * 游标分页列表(「加载更多」):条目、`nextCursor`、两种加载态与失败态,按 key 去重,刷新时作废在途答复。
 * 界面配 `LoadMore`;顶栏通知数据源用的是同一个状态机。
 */
export function useCursorList<T, C = string>({ load, getKey, resetKey, enabled = true, cacheKey }: CursorListOptions<T, C>): CursorList<T, C> {
  const latest = useRef({ load, getKey });
  // 与下面的主 effect 同为提交阶段 effect 且声明在前:换条件的同一次提交里,主 effect 读到的就是最新的 load。
  useIsomorphicLayoutEffect(() => { latest.current = { load, getKey }; });
  // 挂载即拉时首帧(含 SSR)就是加载态,不先画一帧空态。
  const [store] = useState(() => new CursorListStore<T, C>({
    load: (cursor, signal) => latest.current.load(cursor, { signal }),
    getKey: (item) => latest.current.getKey(item),
  }, { loading: enabled, loadingMore: enabled }));
  const stored = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  // 已在 effect 里生效的范围;渲染期发现 resetKey / enabled 变了而 effect 还没跑,先给清空的加载态,不露上一个条件的条目。
  const [applied, setApplied] = useState({ resetKey, enabled, cacheKey });
  const keyChanged = applied.resetKey !== resetKey || applied.cacheKey !== cacheKey;
  const switching = enabled && (keyChanged || !applied.enabled);
  // 懒加载列表(`enabled: false`)换了条件同样不能露上一个条件的条目:清空,但不进加载态、不自动拉。
  const clearing = !enabled && keyChanged;
  const refreshFirst = useCachedFirstPage(store, cacheKey);
  const rearmRetry = useCursorCacheEvents(store, cacheKey, enabled, refreshFirst);
  const lastRun = useRef<{ resetKey: typeof resetKey; cacheKey: string | undefined } | null>(null);
  useIsomorphicLayoutEffect(() => {
    const prev = lastRun.current;
    lastRun.current = { resetKey, cacheKey };
    setApplied((old) => (old.resetKey === resetKey && old.enabled === enabled && old.cacheKey === cacheKey ? old : { resetKey, enabled, cacheKey }));
    const keyMoved = prev !== null && (prev.resetKey !== resetKey || prev.cacheKey !== cacheKey);
    if (!enabled && keyMoved) store.reset();
    if (enabled) {
      store.reset();
      // 只改了 resetKey(键不变)是「条件变了」:清空重拉,不读这个键上一轮的缓存;其余(挂载 / 换键 / 重挂)先画缓存的第一页。
      const wipeOnly = prev !== null && prev.resetKey !== resetKey && prev.cacheKey === cacheKey;
      if (!wipeOnly) seedFromCache(store, cacheKey);
      void refreshFirst();
    }
    // 换条件时懒加载列表也清空(上面 `store.reset()`),只是不自动重拉 —— 换账号后不露上一个账号的条目。
    // 卸载 / 换 resetKey / 关掉 enabled:作废在途请求(含 `enabled: false` 的懒加载列表手动发起的;StrictMode 重挂时再拉一次)。
    return () => store.invalidate();
  }, [store, enabled, resetKey, cacheKey, refreshFirst]);
  const state = useMemo(() => {
    if (switching) return { ...initialCursorListState<T, C>(), loading: true, loadingMore: true };
    return clearing ? initialCursorListState<T, C>() : stored;
  }, [switching, clearing, stored]);
  const actions = useMemo(() => ({
    refresh: async () => { rearmRetry(); await refreshFirst(); },
    loadMore: async () => { await store.loadMore(); },
    reset: async () => { store.reset(); rearmRetry(); await refreshFirst(); },
  }), [store, refreshFirst, rearmRetry]);
  return useMemo(() => ({ ...state, hasMore: state.nextCursor !== null, ...actions }), [state, actions]);
}

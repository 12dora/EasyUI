/**
 * 已写出、但路由还没落地的查询串(纯模块,无 React)。
 *
 * `router.replace` 是异步的:同一 tick 里两个 `useUrlState`(例如带不同 `prefix` 的两个筛选组件)
 * 先后写地址栏,后者若仍以渲染时的旧 `search` 为底,就会把前者刚写的键冲掉。
 * 这里按 pathname 记下"基于哪个旧 search 写出了什么",后来者发现旧 search 没变,就接着前者的结果合并。
 * 路由落地(`search` 变了)后由钩子清除。
 */

import { mergeUrlState, normaliseSearch, type HistoryAdapter, type UrlStateOptions, type UrlStateSchema } from "./url-state";

interface PendingWrite {
  /** 写入时适配器给出的(旧)search。 */
  base: string;
  /** 实际写出的查询串。 */
  written: string;
}

const pending = new Map<string, PendingWrite>();

/** 此刻写地址栏应当以哪个查询串为底:旧 search 没变且有未落地的写入,就用那次的结果。 */
export function effectiveSearch(pathname: string, search: string): string {
  const base = normaliseSearch(search);
  const entry = pending.get(pathname);
  return entry && entry.base === base ? entry.written : base;
}

/** 把 `next` 合并进(含未落地写入的)当前地址栏,得到新查询串。 */
export function pendingQuery<T>(
  history: HistoryAdapter,
  next: T,
  schema: UrlStateSchema<T>,
  options?: UrlStateOptions,
): string {
  return mergeUrlState(effectiveSearch(history.pathname, history.search), next, schema, options);
}

export function recordPendingWrite(history: HistoryAdapter, query: string): void {
  pending.set(history.pathname, { base: normaliseSearch(history.search), written: query });
}

/** 路由追上之后清除(不传 pathname 则全清,测试隔离用)。 */
export function clearPendingSearch(pathname?: string): void {
  if (pathname === undefined) pending.clear();
  else pending.delete(pathname);
}

export function hrefOf(pathname: string, query: string): string {
  return query ? `${pathname}?${query}` : pathname;
}

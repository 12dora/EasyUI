"use client";

/**
 * 媒体查询的共享订阅(只含订阅与快照,不带断点表 / 模拟视口):动效等轻量调用方只引这一个模块。
 * 语义与服务端快照约定见 `use-media-query.ts`。
 */

import { useCallback, useSyncExternalStore } from "react";

function mediaList(query: string): MediaQueryList | null {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return null;
  return window.matchMedia(query);
}

/** 一条查询的共享订阅:一个 MediaQueryList、一个 change 监听,同一查询串的所有调用方共用。 */
interface QueryStore {
  list: MediaQueryList;
  callbacks: Set<() => void>;
  detach: () => void;
}

const stores = new Map<string, QueryStore>();

/** 给 MediaQueryList 挂一个 change 监听,返回摘除函数;老版本 Safari 只有 `addListener`,所以两条路都留着。 */
function attach(list: MediaQueryList, onChange: () => void): () => void {
  if (typeof list.addEventListener === "function") {
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  }
  if (typeof list.addListener === "function") {
    list.addListener(onChange);
    return () => list.removeListener?.(onChange);
  }
  return () => undefined;
}

function openStore(query: string, list: MediaQueryList): QueryStore {
  const callbacks = new Set<() => void>();
  const notify = () => {
    for (const callback of callbacks) callback();
  };
  const store: QueryStore = { list, callbacks, detach: attach(list, notify) };
  stores.set(query, store);
  return store;
}

/** 没有共享订阅时才创建 MediaQueryList(已有订阅的查询不再调 `matchMedia`);环境不支持返回 null。 */
function openStoreFor(query: string): QueryStore | null {
  const list = mediaList(query);
  return list ? openStore(query, list) : null;
}

/** 订阅一个媒体查询的变化;同一查询串全进程只挂一次监听,最后一个订阅者离开时摘除。 */
function listen(query: string, onChange: () => void): () => void {
  const store = stores.get(query) ?? openStoreFor(query);
  if (!store) return () => undefined;
  store.callbacks.add(onChange);
  return () => {
    store.callbacks.delete(onChange);
    if (store.callbacks.size > 0) return;
    store.detach();
    if (stores.get(query) === store) stores.delete(query);
  };
}

/** 当前命中状态:有共享订阅时读它的 MediaQueryList,否则现建一个只读。 */
function matches(query: string): boolean {
  return (stores.get(query)?.list ?? mediaList(query))?.matches ?? false;
}

const serverSnapshot = (): boolean => false;

/** 当前视口是否命中 `query`;服务端与无 `matchMedia` 的环境恒为 `false`。 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback((onStoreChange: () => void) => listen(query, onStoreChange), [query]);
  const snapshot = useCallback(() => matches(query), [query]);
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}

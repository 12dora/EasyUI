"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/** 一条已保存的筛选:`query` 是宿主自己的查询对象(须可 JSON 序列化)。 */
export interface SavedFilter<Q = unknown> {
  id: string;
  label: string;
  query: Q;
  /** 保存时可折叠 `FilterBar` 是否收起;应用条目时宿主写回 `FilterBar collapsed`。未记录(旧条目)为 undefined。 */
  collapsed?: boolean;
}

/** `save` 的附加视图状态(与查询条件一起恢复)。 */
export interface SavedFilterViewState {
  collapsed?: boolean;
}

/** 同步持久化适配器;缺省走 localStorage。服务端同步由宿主在适配器里做(读本地缓存、后台推送)。 */
export interface SavedFilterStorage {
  load: (key: string) => readonly SavedFilter[];
  save: (key: string, items: readonly SavedFilter[]) => void;
}

function isSavedFilter(value: unknown): value is SavedFilter {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === "string" && typeof item.label === "string" && "query" in item;
}

/** 视图字段损坏(非布尔 `collapsed`)只丢该字段,不丢整条已保存搜索。 */
function sanitizeSavedFilter(item: SavedFilter): SavedFilter {
  if (item.collapsed === undefined || typeof item.collapsed === "boolean") return item;
  const rest = { ...item };
  delete rest.collapsed;
  return rest;
}

/** localStorage 适配器:隐私模式 / 配额满 / 内容损坏一律当作空列表、写入静默失败。 */
export const localSavedFilterStorage: SavedFilterStorage = {
  load(key) {
    try {
      const raw = globalThis.localStorage?.getItem(key);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter(isSavedFilter).map(sanitizeSavedFilter) : [];
    } catch {
      return [];
    }
  },
  save(key, items) {
    try {
      globalThis.localStorage?.setItem(key, JSON.stringify(items));
    } catch {
      // 写入失败不打断页面:本次会话内仍可用。
    }
  },
};

/** 存储键:按账号 + 视图隔离,换账号看不到别人的筛选。 */
export function savedFilterStorageKey(accountId: string, viewId: string): string {
  return `easy-ui:saved-filters:${accountId}:${viewId}`;
}

export interface UseSavedFiltersOptions {
  /** 当前账号 id;为空(未登录)时不读不写。 */
  accountId: string | null | undefined;
  /** 视图 id(列表页的稳定标识)。 */
  viewId: string;
  storage?: SavedFilterStorage;
  /** 生成新条目 id;缺省 `crypto.randomUUID` → 时间戳。 */
  createId?: () => string;
}

export interface SavedFiltersApi<Q> {
  items: readonly SavedFilter<Q>[];
  /** 当前范围(账号 + 视图的存储键;未登录为 undefined),原样传给 `SavedFilterBar scope`。 */
  scope: string | undefined;
  /** 保存新条目;`view.collapsed` = 当前 `FilterBar` 的收起状态,应用时一并恢复。 */
  save: (label: string, query: Q, view?: SavedFilterViewState) => SavedFilter<Q>;
  rename: (id: string, label: string) => void;
  remove: (id: string) => void;
  /** 撤销删除:放回 `index` 位置(越界则追加);同 id 已在列表里时不重复插入。 */
  restore: (item: SavedFilter<Q>, index: number) => void;
}

function insertAt<Q>(items: readonly SavedFilter<Q>[], item: SavedFilter<Q>, index: number): readonly SavedFilter<Q>[] {
  if (items.some((entry) => entry.id === item.id)) return items;
  const at = index < 0 ? items.length : Math.min(index, items.length);
  return [...items.slice(0, at), item, ...items.slice(at)];
}

function defaultId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `sf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

interface StoreState<Q> {
  key: string | null;
  items: readonly SavedFilter<Q>[];
  /** 本地编辑过、待写回存储。 */
  dirty: boolean;
}

function loadState<Q>(key: string | null, storage: SavedFilterStorage): StoreState<Q> {
  return { key, items: key ? (storage.load(key) as readonly SavedFilter<Q>[]) : [], dirty: false };
}

/**
 * 按账号 + 视图读写命名筛选;应用某条 = 宿主把 `item.query` 写回自己的查询状态。
 * 存储接口是同步的:换账号 / 视图时在同一次渲染里换成新键的列表(不会闪出上一个账号的条目);
 * 编辑后在提交后写回。要和服务端同步,宿主在适配器里读本地缓存、异步推送,不阻塞界面。
 */
export function useSavedFilters<Q = unknown>({ accountId, viewId, storage = localSavedFilterStorage, createId = defaultId }: UseSavedFiltersOptions): SavedFiltersApi<Q> {
  const key = accountId ? savedFilterStorageKey(accountId, viewId) : null;
  const [state, setState] = useState<StoreState<Q>>(() => loadState<Q>(key, storage));
  const storageRef = useRef(storage);
  const createIdRef = useRef(createId);
  useEffect(() => {
    storageRef.current = storage;
    createIdRef.current = createId;
  });

  let current = state;
  if (state.key !== key) {
    current = loadState<Q>(key, storage);
    setState(current);
  }

  useEffect(() => {
    if (state.dirty && state.key) storageRef.current.save(state.key, state.items);
  }, [state]);

  const commit = useCallback((update: (prev: readonly SavedFilter<Q>[]) => readonly SavedFilter<Q>[]) => {
    setState((prev) => ({ key: prev.key, items: update(prev.items), dirty: prev.key !== null }));
  }, []);

  const save = useCallback(
    (label: string, query: Q, view?: SavedFilterViewState) => {
      const item: SavedFilter<Q> = { id: createIdRef.current(), label: label.trim(), query, ...(view?.collapsed === undefined ? {} : { collapsed: view.collapsed }) };
      commit((prev) => [...prev, item]);
      return item;
    },
    [commit],
  );
  const rename = useCallback((id: string, label: string) => commit((prev) => prev.map((item) => (item.id === id ? { ...item, label: label.trim() } : item))), [commit]);
  const remove = useCallback((id: string) => commit((prev) => prev.filter((item) => item.id !== id)), [commit]);
  const restore = useCallback((item: SavedFilter<Q>, index: number) => commit((prev) => insertAt(prev, item, index)), [commit]);

  const hydrated = useSyncExternalStore(subscribeNothing, clientSnapshot, serverSnapshot);
  return { items: hydrated ? current.items : NO_ITEMS, scope: key ?? undefined, save, rename, remove, restore };
}

const NO_ITEMS: readonly never[] = [];
const subscribeNothing = () => () => {};
const clientSnapshot = () => true;
/** 服务端与水合首帧按「无条目」渲染,水合后再取本地存储,避免 SSR 与客户端首帧不一致。 */
const serverSnapshot = () => false;

"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { EMPTY_COLUMN_STATE, columnStateStorageKey, isColumnState, localColumnStateStorage, type ColumnState } from "./column-state";
import { columnStoreKeyOf, useTableColumnDefaults, type ColumnStateStore } from "./table-column-defaults";

/** 表格(与 `useColumnState`)上的列状态属性。 */
export interface TableColumnStateProps {
  /**
   * 列状态(顺序 / 隐藏 / 列宽)受控值:宿主存服务端时用它 + `onColumnStateChange`。
   * 不给时表格自己持有;给了 `columnStorageKey`(或挂了带 `scope` 的 `TableColumnDefaultsProvider`)就同时存进存储
   * (Provider 的 `store`,没有则 localStorage)。
   * 受控时请乐观更新:`onColumnStateChange` 里同步改这个值,存服务端在后台进行;等服务端返回再改,
   * 松手后列宽会先弹回旧值再跳到新值。
   */
  columnState?: ColumnState;
  /** 列状态改动(列设置里勾选 / 排序 / 重置,或松手 / 按键改完列宽)。非受控时也调,作通知用。 */
  onColumnStateChange?: (state: ColumnState) => void;
  /**
   * 非受控时的持久化键(localStorage 时加前缀 `easy-ui:table-columns:`;Provider 的 `store` 收到原样的键)。
   * 存 localStorage 的多账号宿主把账号带进来,例如 `${accountId}:orders`;给了 `columnState` 时不读不写。
   * 不给时用 `TableColumnDefaultsProvider` 的自动键 `${scope}|${testId}`(没有 Provider / `scope` / `testId` 则不存)。
   */
  columnStorageKey?: string;
}

export interface ColumnStateApi {
  state: ColumnState;
  setState: (next: ColumnState) => void;
  /**
   * 存储里此刻的原样状态(有存储键时读存储,否则同 `state`):写回前按它并回本表不认识的列(`withForeignEntries`),
   * 共用一个键的其他表刚写的条目不被覆盖。
   */
  latest: () => ColumnState;
}

/** `useColumnState` 的参数:表格的列状态属性 + 表格 testId(`TableColumnDefaultsProvider` 的自动键 `${scope}|${testId}` 用)。 */
export interface UseColumnStateOptions extends TableColumnStateProps {
  testId?: string;
}

interface Stored {
  key: string | null;
  store: ColumnStateStore;
  state: ColumnState;
}

/** 没挂 Provider(或没给 `store`)时的存储:localStorage,键加前缀 `easy-ui:table-columns:`。 */
const LOCAL_STORE: ColumnStateStore = {
  read: (key) => localColumnStateStorage.load(columnStateStorageKey(key)) ?? undefined,
  write: (key, state) => localColumnStateStorage.save(columnStateStorageKey(key), state),
};

function readStore(key: string | null, store: ColumnStateStore): ColumnState {
  if (!key) return EMPTY_COLUMN_STATE;
  const saved = store.read(key);
  return saved && isColumnState(saved) ? saved : EMPTY_COLUMN_STATE;
}

function loadStored(key: string | null, store: ColumnStateStore): Stored {
  return { key, store, state: readStore(key, store) };
}

function sameState(a: ColumnState, b: ColumnState): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

const subscribeNothing = () => () => {};
const clientSnapshot = () => true;
/** 服务端与水合首帧按缺省布局渲染,水合后再取存储(同 `useSavedFilters`)。 */
const serverSnapshot = () => false;

/**
 * 存储的通知(`ColumnStateStore.subscribe`,如预加载完成、共用同一个键的另一张表写了):只有挂着的表格重读自己的键,
 * 值没变不重渲染(本表自己刚写的值与存储相同,不动)。订阅时补查一次(挂载与订阅之间预加载已完成)。
 * 宿主的 `write` 须同步更新缓存再通知,否则会把刚写的值弹回旧值。
 */
function useStoreSync(key: string | null, store: ColumnStateStore, setStored: (update: (prev: Stored) => Stored) => void): void {
  useEffect(() => {
    if (!key || !store.subscribe) return;
    const sync = () =>
      setStored((prev) => {
        if (prev.key !== key || prev.store !== store) return prev;
        const next = readStore(key, store);
        return sameState(prev.state, next) ? prev : { ...prev, state: next };
      });
    const unsubscribe = store.subscribe(sync);
    sync();
    return unsubscribe;
  }, [key, store, setStored]);
}

/**
 * 列状态:受控(`columnState`)或表格自持;自持时按存储键读写存储 ——
 * `TableColumnDefaultsProvider` 的 `store`(没有则 localStorage);键 = `columnStorageKey`,没有时 Provider 的 `${scope}|${testId}`。
 * 挂载时读一次;每次提交的改动(列设置 / 松手 / 按键)写一次(空状态 = 删除)。
 * 宿主把列设置按钮放在自己的工具条上时,用它拿到状态,再交给表格的 `columnState` 与 `ColumnSettings`。
 */
export function useColumnState({ columnState, onColumnStateChange, columnStorageKey, testId }: UseColumnStateOptions = {}): ColumnStateApi {
  const defaults = useTableColumnDefaults();
  const controlled = columnState !== undefined;
  const store = defaults.store ?? LOCAL_STORE;
  const key = controlled ? null : columnStoreKeyOf(columnStorageKey, testId, defaults.scope);
  const [stored, setStored] = useState<Stored>(() => loadStored(key, store));
  const onChange = useRef(onColumnStateChange);
  useEffect(() => {
    onChange.current = onColumnStateChange;
  });
  let current = stored;
  if (stored.key !== key || stored.store !== store) {
    current = loadStored(key, store);
    setStored(current);
  }
  useStoreSync(key, store, setStored);
  const setState = useCallback(
    (next: ColumnState) => {
      if (!controlled) {
        setStored((prev) => ({ ...prev, state: next }));
        if (key) store.write(key, next);
      }
      onChange.current?.(next);
    },
    [controlled, key, store],
  );
  const hydrated = useSyncExternalStore(subscribeNothing, clientSnapshot, serverSnapshot);
  const own = hydrated ? current.state : EMPTY_COLUMN_STATE;
  const state = columnState ?? own;
  const latest = useCallback(() => (key ? readStore(key, store) : state), [key, store, state]);
  return { state, setState, latest };
}

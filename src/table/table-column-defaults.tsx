"use client";

/**
 * 全应用的表格列缺省(`TableColumnDefaultsProvider`):列宽拖柄一处打开、列状态(顺序 / 隐藏 / 列宽)换成宿主的存储。
 *
 * 宿主在外壳上挂一次:
 *
 *   <TableColumnDefaultsProvider resizable store={accountColumnStore} scope="app">…</TableColumnDefaultsProvider>
 *
 * - `resizable`:`DataTable` / `ClientTable` / `DensityTable` 的每个叶子数据列都有拖柄(列写 `resizable: false` 的除外;
 *   工具列、展开列、拖拽排序列、勾选列、操作列、虚拟表一律没有);表格 `resizableColumns={false}` 整表关掉;
 * - `store`:代替 localStorage,所有 `columnStorageKey` 与自动键都读写它(受控 `columnState` 仍优先,不读不写);
 * - `scope`:没写 `columnStorageKey` 的表格按 `${scope}|${testId}` 自动存;不给 `scope` 或表格没有 `testId` 时只在本次会话内有效。
 *
 * 没挂 Provider 时行为不变(localStorage、列逐个写 `resizable`)。
 */

import { createContext, useContext, useMemo, type ReactNode } from "react";

import type { ColumnState } from "./column-state";

/**
 * 列状态的存储(宿主实现,例如存到账号偏好)。
 * `read` 同步读宿主的缓存(宿主预先加载);`write` 里宿主应**同步**更新缓存、再在后台写服务端;
 * 空状态(`order` / `hidden` / `widths` 都空)= 删掉这一键。
 */
export interface ColumnStateStore {
  /** 同步读一份存下的状态;`undefined` = 没有。 */
  read(key: string): ColumnState | undefined;
  /** 宿主持久化(内部异步、不等结果);空状态 = 删除。每次提交的改动调一次(松手 / 按键 / 列设置改动),拖动中不调。 */
  write(key: string, state: ColumnState): void;
  /** 可选:宿主缓存变了(如预加载完成)时通知;只有已挂载的表格重读自己的键。返回取消订阅。 */
  subscribe?(listener: () => void): () => void;
}

export interface TableColumnDefaults {
  /** 表格的每个叶子数据列缺省可拖宽(列写 `resizable: false` 的除外);缺省 `false`。 */
  resizable?: boolean;
  /** 代替 localStorage:所有 `columnStorageKey` 与自动键都读写它。 */
  store?: ColumnStateStore;
  /** 没写 `columnStorageKey` 的表格的自动键 `${scope}|${testId}`;没有 `testId` 的表格只在本次会话内有效。 */
  scope?: string;
}

const NO_DEFAULTS: TableColumnDefaults = {};

const TableColumnDefaultsContext = createContext<TableColumnDefaults>(NO_DEFAULTS);

/** 嵌套时逐键合并:内层没给的键沿用外层。`store` 请保持引用稳定(换了引用,表格按新存储重读)。 */
export function TableColumnDefaultsProvider({ resizable, store, scope, children }: TableColumnDefaults & { children: ReactNode }) {
  const outer = useContext(TableColumnDefaultsContext);
  const value = useMemo<TableColumnDefaults>(
    () => ({ resizable: resizable ?? outer.resizable, store: store ?? outer.store, scope: scope ?? outer.scope }),
    [resizable, store, scope, outer],
  );
  return <TableColumnDefaultsContext.Provider value={value}>{children}</TableColumnDefaultsContext.Provider>;
}

export function useTableColumnDefaults(): TableColumnDefaults {
  return useContext(TableColumnDefaultsContext);
}

/** 表格的存储键:`columnStorageKey` 优先;否则有 `scope` 与 `testId` 时 `${scope}|${testId}`;都没有为 `null`(只在会话内)。 */
export function columnStoreKeyOf(columnStorageKey: string | undefined, testId: string | undefined, scope: string | undefined): string | null {
  if (columnStorageKey) return columnStorageKey;
  return scope && testId ? `${scope}|${testId}` : null;
}

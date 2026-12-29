"use client";

/**
 * Tree 的展开状态:受控 / 非受控二选一,检索命中的祖先在此之上临时并入。
 * 检索展开不写宿主状态:查询(或命中集合)变化时重新算一次,用户手动展开 / 折叠后并入基础状态,不再跟着检索走。
 * 非受控的 `defaultExpandAll` 随 `treeData` 走:异步数据到达(空 → 有、父节点变多)时重新全部展开,直到用户展开 / 折叠过一次。
 */
import type { TreeDataNode } from "antd";
import { useMemo, useState, type Key } from "react";

import { matchedAncestorKeys, parentKeysOf, unionKeys, type TreeSubject } from "./tree-filter";

export interface TreeExpansionOptions {
  treeData: readonly TreeDataNode[];
  expandedKeys: Key[] | undefined;
  defaultExpandedKeys: Key[] | undefined;
  defaultExpandAll: boolean;
  /** 检索关键字;空 = 不检索。 */
  filterValue: string;
  /** 自定义标题的可检索文字。 */
  getSubject?: TreeSubject;
}

interface FilterExpansion {
  signature: string;
  keys: Key[];
}

export interface TreeExpansion {
  /** 实际展开的 key(基础状态 ∪ 检索命中的祖先)。 */
  keys: Key[];
  /** 用户展开 / 折叠:antd 回传的就是完整的展开集合,并入基础状态并清掉检索展开。 */
  commit: (next: Key[]) => void;
}

export function useTreeExpansion({ treeData, expandedKeys, defaultExpandedKeys, defaultExpandAll, filterValue, getSubject }: TreeExpansionOptions): TreeExpansion {
  const [inner, setInner] = useState<Key[]>(() => defaultExpandedKeys ?? []);
  const [touched, setTouched] = useState(false);
  // `default*` 只在挂载时读一次。
  const [expandAll] = useState(defaultExpandAll);
  const allParents = useMemo(() => (expandAll ? parentKeysOf(treeData) : []), [expandAll, treeData]);
  const matched = useMemo(() => matchedAncestorKeys(treeData, filterValue, getSubject), [treeData, filterValue, getSubject]);
  const signature = `${filterValue.trim()}\u0000${matched.join("\u0000")}`;
  const [filtered, setFiltered] = useState<FilterExpansion>({ signature, keys: matched });
  // 渲染期重置(React 推荐的派生 state 写法):检索结果变了才重新并入。
  if (filtered.signature !== signature) setFiltered({ signature, keys: matched });
  const base = expandedKeys ?? (expandAll && !touched ? allParents : inner);
  const keys = useMemo(() => unionKeys(base, filtered.signature === signature ? filtered.keys : matched), [base, filtered, signature, matched]);
  const commit = (next: Key[]): void => {
    setInner(next);
    setTouched(true);
    setFiltered({ signature, keys: [] });
  };
  return { keys, commit };
}

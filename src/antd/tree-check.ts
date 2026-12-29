"use client";

/**
 * 隐藏式检索下的勾选:antd 只看得到剪枝后的数据,会丢掉被隐藏的已勾选 key,
 * 也会在兄弟节点被隐藏时把父节点当作「全选」。所以勾选状态与父子传导在完整的树上自己算,
 * 对 antd 用 `checkStrictly` 受控下发(显示用的数据可以是剪枝后的)。
 * 传导口径与 antd 一致:勾选 / 取消向下作用于未禁用的后代,父节点按未禁用的子节点全选 / 半选推导;禁用节点保持自身状态。
 */
import type { TreeDataNode, TreeProps as AntdTreeProps } from "antd";
import { useMemo, useState, type Key } from "react";

interface Entry {
  node: TreeDataNode;
  children: Key[];
  /** 禁用 / 不可勾选:不被传导改写,也不参与父节点的推导。 */
  frozen: boolean;
}

type Entries = Map<Key, Entry>;

function isFrozen(node: TreeDataNode): boolean {
  return node.disabled === true || node.disableCheckbox === true || node.checkable === false;
}

/** 先序登记:父在子前,倒序遍历即「子先于父」。 */
function collectEntries(nodes: readonly TreeDataNode[], out: Entries): Entries {
  for (const node of nodes) {
    const children = node.children ?? [];
    out.set(node.key, { node, children: children.map((child) => child.key), frozen: isFrozen(node) });
    collectEntries(children, out);
  }
  return out;
}

function setSubtree(entries: Entries, checked: Set<Key>, key: Key, value: boolean): void {
  const entry = entries.get(key);
  if (!entry) return;
  if (value) checked.add(key);
  else checked.delete(key);
  for (const child of entry.children) {
    if (!entries.get(child)?.frozen) setSubtree(entries, checked, child, value);
  }
}

function activeChildren(entries: Entries, entry: Entry): Key[] {
  return entry.children.filter((child) => entries.get(child)?.frozen === false);
}

/** 自下而上推导父节点的全选 / 半选;返回半选集合。 */
function settle(entries: Entries, checked: Set<Key>): Set<Key> {
  const half = new Set<Key>();
  for (const [key, entry] of [...entries].reverse()) {
    const kids = entry.frozen ? [] : activeChildren(entries, entry);
    if (kids.length === 0) continue;
    if (kids.every((kid) => checked.has(kid))) {
      checked.add(key);
      continue;
    }
    checked.delete(key);
    if (kids.some((kid) => checked.has(kid) || half.has(kid))) half.add(key);
  }
  return half;
}

interface CheckState {
  checked: Set<Key>;
  half: Set<Key>;
}

function resolveCheck(entries: Entries, keys: readonly Key[]): CheckState {
  const checked = new Set<Key>();
  for (const key of keys) setSubtree(entries, checked, key, true);
  return { checked, half: settle(entries, checked) };
}

function sourceKeys(controlled: AntdTreeProps["checkedKeys"], inner: Key[]): Key[] {
  if (controlled === undefined) return inner;
  return Array.isArray(controlled) ? controlled : controlled.checked;
}

export interface OwnedCheckOptions {
  /** 隐藏式检索 + 可勾选 + 父子传导时才接管。 */
  enabled: boolean;
  /** 完整的树(未剪枝)。 */
  treeData: readonly TreeDataNode[];
  checkedKeys: AntdTreeProps["checkedKeys"];
  defaultCheckedKeys: Key[] | undefined;
  onCheck: AntdTreeProps["onCheck"];
}

/** 下发给 antd 的受控勾选。 */
export interface OwnedCheck {
  checkStrictly: true;
  checkedKeys: { checked: Key[]; halfChecked: Key[] };
  onCheck: NonNullable<AntdTreeProps["onCheck"]>;
}

export function useOwnedCheck({ enabled, treeData, checkedKeys, defaultCheckedKeys, onCheck }: OwnedCheckOptions): OwnedCheck | null {
  const entries = useMemo(() => collectEntries(treeData, new Map()), [treeData]);
  const [inner, setInner] = useState<Key[]>(defaultCheckedKeys ?? []);
  const source = sourceKeys(checkedKeys, inner);
  const state = useMemo(() => resolveCheck(entries, source), [entries, source]);
  if (!enabled) return null;
  return {
    checkStrictly: true,
    checkedKeys: { checked: [...state.checked], halfChecked: [...state.half] },
    onCheck: (_keys, info) => {
      const next = new Set(state.checked);
      setSubtree(entries, next, info.node.key, info.checked);
      const half = settle(entries, next);
      const keys = [...next];
      setInner(keys);
      const checkedNodes = keys.flatMap((key) => entries.get(key)?.node ?? []);
      onCheck?.(keys, { ...info, checkedNodes, halfCheckedKeys: [...half] });
    },
  };
}

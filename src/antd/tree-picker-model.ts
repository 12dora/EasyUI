/** TreePicker 的纯数据部分:类型、树展平、展开种子、过滤。不引 antd。 */
import { matchesChineseQuery, type ChineseQuerySubject } from "../search/chinese-query";

export interface TreePickerNode {
  id: string;
  children?: readonly TreePickerNode[];
}

export interface TreePickerLabels {
  placeholder: string;
  loading: string;
  empty: string;
  failed: string;
  retry: string;
}

export type TreePickerLoad<T extends TreePickerNode> = (ctx: { signal: AbortSignal }) => Promise<readonly T[]>;

export interface TreeOption {
  value: string;
  title: string;
  children?: TreeOption[];
}

export interface TreeIndex<T> {
  options: TreeOption[];
  byId: Map<string, T>;
  /** 有子节点的 key 与深度(有根插槽时数据从深度 1 起)。 */
  parents: { id: string; depth: number }[];
}

export interface TreeAccess<T> {
  getLabel: (node: T) => string;
  getChildren: (node: T) => readonly T[] | undefined;
}

function walk<T>(nodes: readonly T[], depth: number, access: TreeAccess<T>, index: TreeIndex<T>): TreeOption[] {
  return nodes.map((node) => {
    const id = (node as TreePickerNode).id;
    index.byId.set(id, node);
    const kids = access.getChildren(node);
    const option: TreeOption = { value: id, title: access.getLabel(node) };
    if (kids && kids.length > 0) {
      index.parents.push({ id, depth });
      option.children = walk(kids, depth + 1, access, index);
    }
    return option;
  });
}

export function indexTree<T>(nodes: readonly T[], access: TreeAccess<T>, root: { id: string; label: string } | false): TreeIndex<T> {
  const index: TreeIndex<T> = { options: [], byId: new Map(), parents: [] };
  if (!root) {
    index.options = walk(nodes, 0, access, index);
    return index;
  }
  // 根插槽是排在最前的独立节点,不包住数据:勾选不在根与数据之间传导,「全部」时只有根显示选中,
  // 点某个节点即只选它。数据仍按深度 1 记(根占第 0 层),`defaultExpandLevel` 的含义与有无根一致。
  index.options = [{ value: root.id, title: root.label }, ...walk(nodes, 1, access, index)];
  return index;
}

/** 深度小于 level 的父节点展开:level 1 = 第一层展开。 */
export function seedExpanded(parents: TreeIndex<unknown>["parents"], level: number): string[] {
  return parents.filter((p) => p.depth < level).map((p) => p.id);
}

export function nodeMatches<T>(query: string, node: T | undefined, title: string, getSubject?: (node: T) => ChineseQuerySubject): boolean {
  if (node !== undefined && getSubject) return matchesChineseQuery(query, getSubject(node));
  return title.toLowerCase().includes(query.trim().toLowerCase());
}

/**
 * 多选有根插槽时把 antd 回传的 id 换成对外的值:空数组 = 全部,根 id 绝不回传。
 * - 原本不是全部、这次选中 / 勾选了根 → `[]`(全部);
 * - 原本是全部(只有根显示选中)、又选了具体节点 → 去掉根,只留该节点;
 * - 不含根的照原样(取消最后一个节点得到 `[]`,回到全部)。
 */
export function multipleValue(rawIds: readonly string[], rootId: string | undefined, wasAll: boolean): string[] {
  if (rootId === undefined || !rawIds.includes(rootId)) return [...rawIds];
  return wasAll ? rawIds.filter((id) => id !== rootId) : [];
}

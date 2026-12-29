/** Tree 的纯数据部分:节点计数、全部父节点、检索命中。不引 antd 运行时,只用类型。 */
import type { TreeDataNode } from "antd";
import type { Key, ReactNode } from "react";

import { matchesChineseQuery, type ChineseQuerySubject } from "../search/chinese-query";

/** 节点数超过它且给了 `height` 时,`virtual="auto"` 才开虚拟滚动。 */
export const TREE_VIRTUAL_THRESHOLD = 200;

/**
 * 取节点的可检索内容(自定义标题靠它):字符串 = 名称;要按拼音 / 首字母命中,返回 `{ name, namePinyin, namePinyinInitials }`
 * (拼音列由宿主 / 服务端提供,`cai wu bu` 与 `caiwubu` 等价)。
 */
export type TreeSubject = (node: TreeDataNode) => string | ChineseQuerySubject;

/** 节点的检索对象:没给 `getSubject` 时取字符串 / 数字标题作名称。 */
export function treeNodeSubject(node: TreeDataNode, getSubject: TreeSubject | undefined): ChineseQuerySubject {
  if (!getSubject) return { name: treeNodeText(node) };
  const subject = getSubject(node);
  return typeof subject === "string" ? { name: subject } : subject;
}

/** 节点标题里可检索的文字:字符串 / 数字标题;其余(自定义节点)取不到。 */
export function treeNodeText(node: TreeDataNode): string {
  const { title } = node;
  if (typeof title === "string") return title;
  return typeof title === "number" ? String(title) : "";
}

export function countTreeNodes(nodes: readonly TreeDataNode[]): number {
  let total = 0;
  for (const node of nodes) total += 1 + (node.children ? countTreeNodes(node.children) : 0);
  return total;
}

/** 所有有子节点的节点 key(`defaultExpandAll` 用)。 */
export function parentKeysOf(nodes: readonly TreeDataNode[]): Key[] {
  const keys: Key[] = [];
  for (const node of nodes) {
    if (!node.children || node.children.length === 0) continue;
    keys.push(node.key, ...parentKeysOf(node.children));
  }
  return keys;
}

function isHit(node: TreeDataNode, query: string, getSubject: TreeSubject | undefined): boolean {
  return matchesChineseQuery(query, treeNodeSubject(node, getSubject));
}

/** 本身或某个后代命中:收集沿途祖先 key;返回是否有命中。 */
function collectAncestors(nodes: readonly TreeDataNode[], query: string, out: Key[], getSubject: TreeSubject | undefined): boolean {
  let any = false;
  for (const node of nodes) {
    const selfHit = isHit(node, query, getSubject);
    const childHit = node.children ? collectAncestors(node.children, query, out, getSubject) : false;
    if (childHit) out.push(node.key);
    any = any || selfHit || childHit;
  }
  return any;
}

/** 命中节点的祖先 key(要展开才能看到命中);空查询返回空数组。 */
export function matchedAncestorKeys(nodes: readonly TreeDataNode[], query: string, getSubject?: TreeSubject): Key[] {
  if (query.trim() === "") return [];
  const out: Key[] = [];
  collectAncestors(nodes, query, out, getSubject);
  return out;
}

/**
 * 隐藏未命中的节点:命中节点连同整棵子树保留,未命中但有命中后代的节点只保留命中的那几支;空查询原样返回。
 */
export function filterTreeData(nodes: readonly TreeDataNode[], query: string, getSubject?: TreeSubject): TreeDataNode[] {
  if (query.trim() === "") return [...nodes];
  const kept: TreeDataNode[] = [];
  for (const node of nodes) {
    if (isHit(node, query, getSubject)) {
      kept.push(node);
      continue;
    }
    const children = node.children ? filterTreeData(node.children, query, getSubject) : [];
    if (children.length > 0) kept.push({ ...node, children });
  }
  return kept;
}

export function unionKeys(base: readonly Key[], extra: readonly Key[]): Key[] {
  if (extra.length === 0) return [...base];
  return [...new Set([...base, ...extra])];
}

/**
 * 把函数型标题包一层:antd 先求值节点的 `title` 函数,不再走树级 `titleRender`,所以要在数据里合成;
 * `wrap(node, title)` 收到求值后的标题。没有函数型标题的分支原样复用。
 */
export function wrapFunctionTitles(nodes: readonly TreeDataNode[], wrap: (node: TreeDataNode, title: ReactNode) => ReactNode): TreeDataNode[] {
  return nodes.map((node) => {
    const children = node.children ? wrapFunctionTitles(node.children, wrap) : undefined;
    const { title } = node;
    const next: TreeDataNode = children ? { ...node, children } : node;
    if (typeof title !== "function") return next;
    return { ...next, title: (data: TreeDataNode): ReactNode => wrap(data, title(data)) };
  });
}

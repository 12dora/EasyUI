/**
 * `searchColumn({ suggest: { multiple, parentOf } })` 列表里的层级与勾选规则(纯函数)。
 *
 * 层级只认本页建议里的记录:`parentOf` 指向的上级不在本页时,该行按顶层显示。
 * 勾选规则(URL 里只写勾着的 id,上级的范围由服务端展开;本页常是搜索收窄或截断后的一部分,
 * 所以绝不按本页的下级去拆分一个已勾的上级):
 * - 勾上一行:写它的 id,并去掉本页已知的、它已勾着的下级(已被它包含);
 * - 上级勾着时它的下级显示为「已含在上级中」并禁用(先看上级:上级与下级同时在 URL 里也按已含显示);
 *   要排除某个下级,先取消上级再逐个勾下级;
 * - 只勾了部分下级的上级显示为半选;下级全勾上不自动并成上级。
 */

import type { EntityPickerItem } from "../antd/entity-picker";

export interface SuggestTree {
  /** 行 id → 上级 id(上级在本页)。 */
  parent: ReadonlyMap<string, string>;
  /** 上级 id → 下级 id(按本页顺序)。 */
  children: ReadonlyMap<string, readonly string[]>;
}

export const EMPTY_TREE: SuggestTree = { parent: new Map(), children: new Map() };

/** 宿主的 `parentOf` 抛错或指向自己:当作没有上级。 */
function safeParent<S extends EntityPickerItem>(item: S, parentOf: (item: S) => string | null | undefined): string | null {
  try {
    const id = parentOf(item);
    return typeof id === "string" && id && id !== item.id ? id : null;
  } catch {
    return null;
  }
}

export function suggestTreeOf<S extends EntityPickerItem>(items: readonly S[], parentOf: (item: S) => string | null | undefined): SuggestTree {
  const ids = new Set(items.map((item) => item.id));
  const parent = new Map<string, string>();
  const children = new Map<string, string[]>();
  for (const item of items) {
    const id = safeParent(item, parentOf);
    if (id === null || !ids.has(id)) continue;
    parent.set(item.id, id);
    children.set(id, [...(children.get(id) ?? []), item.id]);
  }
  return { parent, children };
}

/** 由近到远的上级;数据成环时走到重复处为止。 */
export function ancestorsOf(id: string, tree: SuggestTree): string[] {
  const out: string[] = [];
  const seen = new Set([id]);
  for (let current = tree.parent.get(id); current !== undefined && !seen.has(current); current = tree.parent.get(current)) {
    seen.add(current);
    out.push(current);
  }
  return out;
}

function descendantsOf(id: string, tree: SuggestTree): string[] {
  const out: string[] = [];
  const seen = new Set([id]);
  const stack = [...(tree.children.get(id) ?? [])];
  for (let next = stack.pop(); next !== undefined; next = stack.pop()) {
    if (seen.has(next)) continue;
    seen.add(next);
    out.push(next);
    stack.push(...(tree.children.get(next) ?? []));
  }
  return out;
}

/** 显示顺序:顶层按其自身或任一下级在本页最先出现的位置,下级紧跟在上级下面(深度优先)。 */
export function treeRows<S extends EntityPickerItem>(ranked: readonly S[], tree: SuggestTree): { item: S; depth: number }[] {
  const byId = new Map(ranked.map((item) => [item.id, item]));
  const rows: { item: S; depth: number }[] = [];
  const placed = new Set<string>();
  const emit = (item: S, depth: number) => {
    if (placed.has(item.id)) return;
    placed.add(item.id);
    rows.push({ item, depth });
    for (const childId of tree.children.get(item.id) ?? []) {
      const child = byId.get(childId);
      if (child) emit(child, depth + 1);
    }
  };
  for (const item of ranked) {
    const root = byId.get(ancestorsOf(item.id, tree).at(-1) ?? item.id);
    if (root) emit(root, 0);
  }
  return rows;
}

/** checked 自己勾着;implied 随上级勾着;mixed 自己没勾、有下级勾着;unchecked 都没有。 */
export type SuggestRowState = "checked" | "implied" | "mixed" | "unchecked";

export function rowStateOf(id: string, selected: ReadonlySet<string>, tree: SuggestTree): SuggestRowState {
  if (ancestorsOf(id, tree).some((ancestor) => selected.has(ancestor))) return "implied";
  if (selected.has(id)) return "checked";
  return descendantsOf(id, tree).some((child) => selected.has(child)) ? "mixed" : "unchecked";
}

/** 勾 / 取消一行后 URL 里的 id(规则见文件头);已含在已勾上级中的行不变(界面上禁用);不在本页的已选 id 原样保留。 */
export function toggledIds(ids: readonly string[], id: string, tree: SuggestTree): string[] {
  if (ancestorsOf(id, tree).some((ancestor) => ids.includes(ancestor))) return [...ids];
  if (ids.includes(id)) return ids.filter((other) => other !== id);
  const covered = new Set(descendantsOf(id, tree));
  return [...ids.filter((other) => !covered.has(other)), id];
}

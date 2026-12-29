/**
 * 表头排序的共用口径(`DataTable` / `ClientTable` / `DataTableShell` 三张表同一套)。
 *
 * - 排序 key:`sortKeyFrom`(`dataIndex` 优先、路径拼 `a.b`,再列 `key`),与卡片排序下拉、`parseSort` 读回的 key 一致;
 * - 第三次点击:翻向,不清空。URL 没有「显式未排序」的槽位,缺省排序会在下次刷新时回来,箭头也会跳;
 *   表格把 `SORT_DIRECTIONS_FLIP` 交给 antd,表头在升 / 降之间循环,提示文案也随之正确。
 *   列上自己给了 `sortDirections` 的照旧(antd 仍可能报「清空」,`sorterSort` 按当前排序翻向)。
 */

import type { SorterResult, SortOrder } from "antd/es/table/interface";

import { sortKeyFrom } from "./table-cards-columns";
import type { TableSort } from "./table-query";

/** 表头排序方向循环:升 → 降 → 升(没有「取消排序」这一档)。 */
export const SORT_DIRECTIONS_FLIP: SortOrder[] = ["ascend", "descend", "ascend"];

/** 多列排序时生效的那一项:最后一个带方向的(刚点的那列,antd 追加在末尾)。 */
export function activeSorter<T>(sorter: SorterResult<T> | SorterResult<T>[]): SorterResult<T> | undefined {
  return (Array.isArray(sorter) ? [...sorter].reverse() : [sorter]).find((entry) => entry.order);
}

/** 排序结果里的排序 key:与列定义同一口径(`field` 即 `dataIndex`,再 `columnKey`)。 */
export function sorterKeyOf<T>(entry: SorterResult<T>): string {
  return sortKeyFrom(entry.field, entry.columnKey);
}

/**
 * antd 排序结果 → `TableSort`。只认单列:`sorter.multiple` 时取最后一个有方向的列。
 *
 * antd 报「清空」(列上自己的 `sortDirections` 走到了头)时翻向当前排序;清空时 antd 不给 `field` /
 * `columnKey`,单列排序下只能是当前那列。没有当前排序时返回 `null`。
 */
export function sorterSort<T>(
  sorter: SorterResult<T> | SorterResult<T>[],
  current: TableSort | null = null,
): TableSort | null {
  const active = activeSorter(sorter);
  if (!active) return current ? { key: current.key, order: current.order === "asc" ? "desc" : "asc" } : null;
  const key = sorterKeyOf(active);
  return key ? { key, order: active.order === "ascend" ? "asc" : "desc" } : null;
}

/** `DataTableShell` 的多列排序串 `key:asc,key2:desc`(每段可用 `parseSort` 读回);一列都没有方向 = `null`。 */
export function sorterSortString<T>(sorter: SorterResult<T> | SorterResult<T>[]): string | null {
  const list = Array.isArray(sorter) ? sorter : [sorter];
  const parts = list
    .filter((entry) => entry.order && sorterKeyOf(entry) !== "")
    .map((entry) => `${sorterKeyOf(entry)}:${entry.order === "ascend" ? "asc" : "desc"}`);
  return parts.length > 0 ? parts.join(",") : null;
}

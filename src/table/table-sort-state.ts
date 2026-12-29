"use client";

/**
 * 列排序状态(`ClientTable` / `TableCards` 的 `sort` / `defaultSort` / `onSortChange`)。
 *
 * 与 `DataTable` 的 `TableQuery` 同一种值:`TableSort`(`{ key, order }`,`key` = 列的 `dataIndex`,
 * 没有时取列 `key`)或 `null`(未排序)。给了 `sort`(含 `null`)就是受控:组件只画这个值,
 * 表头点击 / 卡片排序下拉都只经 `onSortChange` 报出新值;不给就是非受控,从 `defaultSort` 起步自己记。
 */

import { useState } from "react";

import type { TableSort } from "./table-query";

export interface TableSortStateProps {
  /** 受控的当前排序;`null` = 未排序。给了就不再自己记,改动只经 `onSortChange` 报出。 */
  sort?: TableSort | null;
  /** 非受控时的初始排序(只在挂载时读一次)。 */
  defaultSort?: TableSort | null;
  /** 排序改动:表头点击与手机卡片的排序下拉都走这里;`null` = 清掉排序。 */
  onSortChange?: (sort: TableSort | null) => void;
}

/** `[当前排序, 改排序]`:受控看 `sort`,非受控用自己的状态;两种都回调 `onSortChange`。 */
export function useSortState({ sort, defaultSort, onSortChange }: TableSortStateProps) {
  const [local, setLocal] = useState<TableSort | null>(defaultSort ?? null);
  const controlled = sort !== undefined;
  const active = controlled ? sort : local;
  const change = (next: TableSort | null) => {
    if (sameSort(active, next)) return;
    if (!controlled) setLocal(next);
    onSortChange?.(next);
  };
  return [active, change] as const;
}

function sameSort(left: TableSort | null, right: TableSort | null): boolean {
  if (left === null || right === null) return left === right;
  return left.key === right.key && left.order === right.order;
}

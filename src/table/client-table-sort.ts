"use client";

/**
 * `ClientTable` 的排序接线:一份 `TableSort` 状态(`useSortState`)写成可排序列的受控 `sortOrder`。
 *
 * 只认有排序 key(`dataIndex` 或 `key`)的列:antd 对两者都没有的列在 `onChange` 里不给 `field` / `columnKey`,
 * 认不出是哪一列,也就没法报给 `onSortChange`。这类列留给 antd 自己排(本地排序,不上报):
 * 点了它,这一层的排序清成 `null` 并暂时不再接管 `sortOrder`,antd 用它自己的状态画箭头、排行;
 * 之后任何有 key 的排序(表头、卡片、宿主受控值)一出现就恢复接管。
 *
 * 表头第三次点击与 `DataTable` 同一口径:翻向,不清空(`sorterSort` 带上当前排序)。清掉排序走卡片排序下拉的「未排序」或宿主受控值。
 */

import type { ColumnsType } from "antd/es/table";
import type { SorterResult, SortOrder } from "antd/es/table/interface";
import { useMemo, useState } from "react";

import { activeSorter, sorterSort } from "./data-table-sort";
import { sortKeyOf, sortMatches } from "./table-cards-columns";
import type { MobileColumn } from "./table-columns";
import type { TableSort } from "./table-query";
import { useSortState, type TableSortStateProps } from "./table-sort-state";

export interface ClientTableSort<T> {
  sort: TableSort | null;
  setSort: (next: TableSort | null) => void;
  /** 写好受控 `sortOrder` 的列(antd 自排无 key 列期间原样返回)。 */
  columns: ColumnsType<T>;
  /** 屏幕顺序不是数据顺序:`sort` 对得上某个可排序列,或 antd 正在自排无 key 列。拖拽据此停用。 */
  sorted: boolean;
  /** 表头 `onChange` 的排序动作。 */
  onHeaderSort: (sorter: SorterResult<T> | SorterResult<T>[]) => void;
}

export function useClientTableSort<T extends object>(props: TableSortStateProps, columns: ColumnsType<T>): ClientTableSort<T> {
  const [sort, setSort] = useSortState(props);
  const [local, setLocal] = useState(false);
  // 有 key 的排序回来了(卡片、宿主受控值):不再让 antd 自排。按渲染期调整状态,不多画一帧。
  if (local && sort !== null) setLocal(false);
  const localActive = local && sort === null;
  const controlled = useMemo(() => (localActive ? columns : withSortOrder(columns, sort)), [columns, sort, localActive]);
  const onHeaderSort = (sorter: SorterResult<T> | SorterResult<T>[]) => {
    const keyless = isKeylessSort(sorter);
    setLocal(keyless);
    setSort(keyless ? null : sorterSort(sorter, sort));
  };
  return { sort, setSort, columns: controlled, sorted: localActive || sortMatches(columns, sort), onHeaderSort };
}

/** 生效的排序落在一列没有 `dataIndex` / `key` 的列上。 */
function isKeylessSort<T>(sorter: SorterResult<T> | SorterResult<T>[]): boolean {
  const active = activeSorter(sorter);
  return Boolean(active) && active?.field === undefined && active?.columnKey === undefined;
}

/**
 * 把这一层持有的排序写成受控的 `sortOrder`。
 *
 * 每个有 key 的可排序列都显式给出 `sortOrder`(未排序 = `null`),antd 就按它排行、画箭头 —— 于是手机卡片上
 * 选的排序转回桌面仍然成立,宿主受控地清掉排序时表头箭头也跟着清,表头点击回写这份状态。
 * 无 key 的可排序列不写(见文件头)。
 *
 * 列组要下钻:排序写在叶子列上,只扫一层的话「分组里的可排序列」在卡片上排得好好的,
 * 一转回表格就散了(卡片那边本来就是把列组拍平来读的)。
 */
function withSortOrder<T extends object>(columns: ColumnsType<T>, sort: TableSort | null): ColumnsType<T> {
  return columns.map((column) => {
    const entry = column as MobileColumn<T> & { children?: ColumnsType<T> };
    if (entry.children && entry.children.length > 0) {
      return { ...entry, children: withSortOrder(entry.children, sort) } as ColumnsType<T>[number];
    }
    const key = sortKeyOf(entry);
    if (!entry.sorter || key === "") return column;
    const order: SortOrder = sort !== null && key === sort.key ? (sort.order === "asc" ? "ascend" : "descend") : null;
    return { ...entry, sortOrder: order };
  });
}

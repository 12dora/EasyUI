"use client";

/**
 * `DensityTable` 的合并接线。它是 antd `Table` 的薄包装:排序 / 筛选 / 页码可以留在 antd 里(非受控),
 * 这一层看不到屏幕顺序。有合并列时接管 `onChange`(宿主的照常调用),记下 antd 报出的排序、筛选、页码,
 * 与列上的受控值(`sortOrder` / `filteredValue`、`pagination.current` / `pageSize`)合起来还原屏幕顺序;
 * 还没有过表头动作时取列上的 `defaultSortOrder` / `defaultFilteredValue` 与 `pagination.defaultCurrent` /
 * `defaultPageSize`(antd 缺省每页 10 行)。没有合并列时什么都不接。
 */

import type { ColumnsType, TablePaginationConfig, TableProps } from "antd/es/table";
import type { FilterValue, SorterResult, SortOrder } from "antd/es/table/interface";
import { useMemo, useState } from "react";

import { activeSorter, sorterKeyOf } from "./data-table-sort";
import { columnKeyOf, sortKeyOf } from "./table-cards-columns";
import { hasMergeColumn, leavesOf, useMergedColumns, type Leaf, type MergePager } from "./table-merge";
import type { TableSort } from "./table-query";

type OnChange<T> = NonNullable<TableProps<T>["onChange"]>;

/** antd 与 `onChange` 同一个缺省页大小。 */
const ANTD_PAGE_SIZE = 10;

const NO_ROWS: readonly never[] = [];

/** `onChange` 记下的 antd 状态;`sort` / `filters` 为 `undefined` = 还没有过表头动作。 */
interface TrackedView {
  sort?: TableSort | null;
  filters?: Record<string, FilterValue | null>;
  page?: number;
  pageSize?: number;
}

function orderOf(order: SortOrder | undefined): TableSort["order"] | null {
  if (order === "ascend") return "asc";
  return order === "descend" ? "desc" : null;
}

function sortOfSorter<T>(sorter: SorterResult<T> | SorterResult<T>[]): TableSort | null {
  const active = activeSorter(sorter);
  const order = orderOf(active?.order ?? undefined);
  return active && order ? { key: sorterKeyOf(active), order } : null;
}

function leafSort<T>(leaf: Leaf<T> | undefined, order: SortOrder | undefined): TableSort | null {
  const direction = orderOf(order);
  return leaf && direction ? { key: sortKeyOf(leaf), order: direction } : null;
}

/** 生效的排序:有列受控(`sortOrder` 给了值,含 `null`)就只看受控列;否则 `onChange` 记下的;再否则 `defaultSortOrder`。 */
function viewSort<T>(leaves: readonly Leaf<T>[], tracked: TableSort | null | undefined): TableSort | null {
  const sortable = leaves.filter((leaf) => Boolean(leaf.sorter));
  if (sortable.some((leaf) => leaf.sortOrder !== undefined)) {
    const controlled = sortable.find((leaf) => orderOf(leaf.sortOrder ?? undefined) !== null);
    return leafSort(controlled, controlled?.sortOrder ?? undefined);
  }
  if (tracked !== undefined) return tracked;
  const initial = sortable.find((leaf) => orderOf(leaf.defaultSortOrder ?? undefined) !== null);
  return leafSort(initial, initial?.defaultSortOrder ?? undefined);
}

/** 非受控的筛选列补上 antd 当前的筛选值(`onChange` 记下的,或 `defaultFilteredValue`)。 */
function withViewFilters<T>(leaves: readonly Leaf<T>[], tracked: TrackedView["filters"]): ColumnsType<T> {
  return leaves.map((leaf) => {
    if (!leaf.onFilter || leaf.filteredValue !== undefined) return leaf;
    const value = tracked === undefined ? leaf.defaultFilteredValue : tracked[columnKeyOf(leaf)];
    return { ...leaf, filteredValue: value ?? null };
  });
}

function viewPager(pagination: false | TablePaginationConfig | undefined, tracked: TrackedView): MergePager | null {
  if (pagination === false) return null;
  const config = pagination ?? {};
  return {
    page: config.current ?? tracked.page ?? config.defaultCurrent ?? 1,
    pageSize: config.pageSize ?? tracked.pageSize ?? config.defaultPageSize ?? ANTD_PAGE_SIZE,
    total: config.total,
  };
}

export interface TrackedMergeInput<T> {
  columns: ColumnsType<T> | undefined;
  rows: readonly T[] | undefined;
  pagination: TableProps<T>["pagination"];
  onChange: TableProps<T>["onChange"];
  off: boolean;
  childrenColumnName?: string;
}

export interface TrackedMerge<T> {
  columns: ColumnsType<T> | undefined;
  onChange: TableProps<T>["onChange"];
}

/** 合并列 → 换好 `onCell` 的列 + 记录 antd 状态的 `onChange`;没有合并列或不适用时两者原样返回。 */
export function useTrackedMerge<T>({ columns, rows, pagination, onChange, off, childrenColumnName }: TrackedMergeInput<T>): TrackedMerge<T> {
  const [view, setView] = useState<TrackedView>({});
  const active = !off && hasMergeColumn(columns);
  const handler = useMemo((): TableProps<T>["onChange"] => {
    if (!active) return onChange;
    const tracked: OnChange<T> = (next, filters, sorter, extra) => {
      setView({ sort: sortOfSorter(sorter), filters, page: next.current, pageSize: next.pageSize });
      onChange?.(next, filters, sorter, extra);
    };
    return tracked;
  }, [active, onChange]);
  const leaves = useMemo(() => (active && columns ? leavesOf(columns) : []), [active, columns]);
  const viewColumns = useMemo(() => withViewFilters(leaves, view.filters), [leaves, view.filters]);
  const sort = useMemo(() => viewSort(leaves, view.sort), [leaves, view.sort]);
  const merged = useMergedColumns<T>({
    columns,
    viewColumns,
    rows: rows ?? NO_ROWS,
    sort,
    pager: viewPager(pagination, view),
    off: !active,
    childrenColumnName,
  });
  return { columns: merged, onChange: handler };
}

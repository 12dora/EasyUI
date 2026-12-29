"use client";

/**
 * `ClientTable` 的本地分页:页码 + 页大小是组件自己的状态(没有查询串可放)。
 *
 * - 表头筛选或调用方的 `pageSize` 变了 → 第 1 页。
 * - 行变了(按内容认:每行的 `rowKey`,逐项比较)→ 旧行里还有任意一个 key 在新行里(就地编辑、删一行、追加)
 *   就留在本页(夹到末页);一个不剩(换了一批结果,如宿主侧检索)→ 第 1 页。
 * - 行内容没变、只是数组换了身份(`rows={list ?? []}`、`rows={[...rows]}`、`rows={x.map(...)}` 每次渲染一个新数组)
 *   什么都不做:不改状态、不多渲染一趟。
 * - 手机卡片(`scope = "cards"`)交出去的页码再按筛选后的行数夹到末页:还留着 60 行、筛选只剩 18 行时
 *   不会停在空白的第 3 页。桌面表格(`"table"`)不在这里夹:antd 按它自己筛出的行夹页,判定函数拿到的是选项原值,
 *   这里另算一遍条数只会与 antd 对不上(把能翻的页夹回去)。
 * - 不分页(`"off"`)时什么都不算:不取 key、不比筛选。
 *
 * 在渲染期调整状态(React 的「从 props 推导状态」做法)而不是放进 effect:一份刚缩成一页的列表停在
 * 第 3 页时,effect 要先画一帧空表才纠正得过来。
 */

import type { ColumnsType, TableProps } from "antd/es/table";
import { useMemo, useState } from "react";

import { filterRows, filterSnapshotOf, rowKeyOf, type FilterSnapshot } from "./table-cards-columns";

export { filterSnapshotOf, type FilterSnapshot };

export interface ClientPaging {
  page: number;
  pageSize: number;
}

const NO_KEYS: readonly string[] = [];
const NO_FILTERS: FilterSnapshot = [];

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a === b || (a.length === b.length && a.every((value, index) => value === b[index]));
}

function sameSnapshot(a: FilterSnapshot, b: FilterSnapshot): boolean {
  return a.length === b.length && a.every(([key, values], index) => key === b[index][0] && sameList(values, b[index][1]));
}

interface Seen {
  keys: readonly string[];
  filters: FilterSnapshot;
  pageSize: number;
}

/** 旧行里任意一个 key 还在新行里 → 留在本页(夹到末页);一个不剩 = 换了一批结果 → 第 1 页。 */
function survivingPage(before: readonly string[], after: readonly string[], paging: ClientPaging): number {
  const kept = new Set(before);
  if (!after.some((key) => kept.has(key))) return 1;
  return Math.min(paging.page, Math.max(1, Math.ceil(after.length / paging.pageSize)));
}

/** 这一轮要不要调整状态;要的话给出新的页码 / 页大小。 */
function nextPaging(seen: Seen, current: Seen, paging: ClientPaging): ClientPaging | null {
  const resized = seen.pageSize !== current.pageSize;
  const refiltered = !sameSnapshot(seen.filters, current.filters);
  if (!resized && !refiltered && sameList(seen.keys, current.keys)) return null;
  // 调用方改了默认页大小才跟着回到默认值,用户在分页器里选的档位不能被普通重渲染吞掉。
  const size = resized ? current.pageSize : paging.pageSize;
  const page = resized || refiltered ? 1 : survivingPage(seen.keys, current.keys, paging);
  return { page, pageSize: size };
}

/** 谁画这一页:`"table"` = antd 表格(antd 自己夹页),`"cards"` = 手机卡片(这里按筛选后的行数夹页),`"off"` = 不分页。 */
export type ClientPagingScope = "table" | "cards" | "off";

/** 本地页码;`rows` 按内容比较,数组身份变了但内容不变时不改状态。`"off"`(不分页)时不做任何派生。 */
export function useClientPaging<T extends object>(rows: readonly T[], columns: ColumnsType<T>, pageSize: number, rowKey: TableProps<T>["rowKey"], scope: ClientPagingScope) {
  const enabled = scope !== "off";
  const keys = useMemo(() => (enabled ? rows.map((row, index) => String(rowKeyOf(rowKey, row, index))) : NO_KEYS), [enabled, rows, rowKey]);
  const filters = enabled ? filterSnapshotOf(columns) : NO_FILTERS;
  const [paging, setPaging] = useState<ClientPaging>({ page: 1, pageSize });
  const [seen, setSeen] = useState<Seen>({ keys, filters, pageSize });
  const current: Seen = { keys, filters, pageSize };
  const next = nextPaging(seen, current, paging);
  if (next) {
    setSeen(current);
    if (next.page !== paging.page || next.pageSize !== paging.pageSize) setPaging(next);
  }
  const lastPage = scope === "cards" ? Math.max(1, Math.ceil(filterRows(rows, columns).length / paging.pageSize)) : Infinity;
  const shown = useMemo(() => (paging.page > lastPage ? { ...paging, page: lastPage } : paging), [paging, lastPage]);
  return [shown, setPaging] as const;
}

"use client";

/**
 * `DataTable` 的卡片形态(紧凑版式 `useCompactLayout()` 下,`mobile` 不是 `"table"` 时)。
 *
 * 只是把同一份分页 / 查询状态接到 `TableCards` 上;刷新态(已有行或 `state.refreshing` 时调暗 + 进度条、
 * 首次加载出骨架)由 `TableCards` 按 `loading` / `refreshing` 与行数判断(`loadState`),和表格形态同一口径。
 */

import type { ColumnsType } from "antd/es/table";

import { useMemo } from "react";

import type { DataTableBaseProps } from "./data-table";
import { cardsPager, pageChangePatch, serverPagerState } from "./data-table-pager";
import { useCardsVersion } from "./data-table-actions";
import { TableCards, type TableCardsPagination } from "./table-cards";
import type { Page, TableQuery, TableSort } from "./table-query";

type DataTableCardsProps<T extends object> = Pick<
  DataTableBaseProps<T>,
  | "testId"
  | "query"
  | "rowKey"
  | "labels"
  | "empty"
  | "actionsKey"
  | "rowSelection"
  | "expandable"
  | "hideEmptyFields"
  | "rowClassName"
  | "cardClassName"
  | "expandToggleLabel"
  | "expandToggleTestId"
  | "locale"
  | "onRow"
  | "rowHref"
  | "onRowActivate"
  | "rowMotion"
  | "highlightRowKey"
  | "actions"
  | "cellsVersion"
> & {
  columns: ColumnsType<T>;
  /** 已由 `DataTable` 从 `page` / `state` 统一解出(`tableLoad`)。 */
  page: Page<T> | null;
  loading: boolean;
  refreshing: boolean;
};

/**
 * 手机形态。表头的两条通路原样复用:一次筛选 / 排序 / 翻页仍然只是交给查询钩子的一个
 * patch,所以 URL、请求与回退键分不出这次操作来自表头还是卡片。
 */
export function DataTableCards<T extends object>({
  testId,
  columns,
  page,
  query,
  rowKey,
  labels,
  loading,
  refreshing,
  empty,
  actionsKey,
  rowSelection,
  expandable,
  hideEmptyFields,
  rowClassName,
  cardClassName,
  expandToggleLabel,
  expandToggleTestId,
  locale,
  onRow,
  rowHref,
  onRowActivate,
  rowMotion,
  highlightRowKey,
  actions,
  cellsVersion,
}: DataTableCardsProps<T>) {
  const { current, pageSize, total } = serverPagerState(page, query);
  const pagination = useMemo(() => cardsPagination(query, { current, pageSize, total }), [query, current, pageSize, total]);
  const cardsVersion = useCardsVersion(cellsVersion, actions);
  return (
    <div data-test-id={testId} data-part="table-root">
      <TableCards<T>
        testId={testId}
        columns={columns}
        rows={rowsOf(page)}
        rowKey={rowKey}
        labels={labels}
        locale={locale}
        loading={loading}
        refreshing={refreshing}
        empty={empty}
        actionsKey={actionsKey}
        rowSelection={rowSelection}
        expandable={expandable}
        hideEmptyFields={hideEmptyFields}
        rowClassName={rowClassName}
        cardClassName={cardClassName}
        expandToggleLabel={expandToggleLabel}
        expandToggleTestId={expandToggleTestId}
        onRow={onRow}
        rowHref={rowHref}
        onRowActivate={onRowActivate}
        rowMotion={rowMotion}
        highlightRowKey={highlightRowKey}
        // 宿主 `cellsVersion` + `actions.items` / `actions.note`(操作列经 ref 读它们,列身份不变):变了卡片才重画。
        cellsVersion={cardsVersion}
        onFilters={(filters) => query.apply({ filters })}
        // 排序不许清:URL 没有"显式未排序"的槽位,清掉下次刷新会被默认排序顶回来
        // (与表头"第三次点击 = 翻向"同一条规矩)。下拉里也就不给"未排序"这一项。
        // 排序的唯一来源是 `query`(含 `defaults.sort`),不再从列上的 `sortOrder` 反推。
        sort={query.query.sort}
        onSortChange={(sort: TableSort | null) => {
          if (sort) query.apply({ sort });
        }}
        sortClearable={false}
        pagination={pagination}
        totals={cardsTotalsOf(page)}
        pageTotals={page?.pageTotals}
      />
    </div>
  );
}

/** 空表(`total <= 0` 或无当前页行)时不把 `Page.totals` 的零值传给手机合计卡。 */
function cardsTotalsOf<T extends object>(page: Page<T> | null): Page<T>["totals"] {
  if (!page || page.total <= 0 || page.items.length === 0) return undefined;
  return page.totals;
}

const NO_ROWS: readonly never[] = [];

/** 当前页的行;还没有页时给同一个空数组(卡片的筛选 / 排序缓存不会因为新的 `[]` 失效)。 */
function rowsOf<T extends object>(page: Page<T> | null): readonly T[] {
  return page ? page.items : NO_ROWS;
}

/** 卡片分页:与表格分页读同一组数字(`serverPagerState`),翻页走与表头同一个 patch。 */
function cardsPagination(query: TableQuery, state: { current: number; pageSize: number; total: number }): TableCardsPagination {
  return cardsPager(state, (next, size) => query.apply(pageChangePatch(state.pageSize, next, size)));
}

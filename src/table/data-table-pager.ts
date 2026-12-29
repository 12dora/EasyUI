/**
 * 分页器的唯一映射(`DataTable` / `ClientTable` / `DataTableShell` 的 antd 分页器,与手机卡片的简版分页器)。
 *
 * 三张表同一份外观:右下角(antd 6 `placement`,旧名 `position` 每次渲染都会打弃用警告)、页大小档位
 * `PAGE_SIZE_OPTIONS`(可覆盖)、默认带页大小切换、「条/页」文案(`pagerConfig`,与 `ListPagination` 同源)。
 * 差别只在输入:服务端分页给 `total`;本地分页(`ClientTable`)小号、只有一页时整个不出现(`local: true`)。
 */

import type { TablePaginationConfig } from "antd/es/table";

import type { TableCardsPagination } from "./table-cards";
import { pagerConfig } from "./table-pager";
import type { Page, TableQuery } from "./table-query";

export interface PagerState {
  current: number;
  pageSize: number;
  /** 服务端总行数;本地分页不给(antd 按 `dataSource` 自己数,卡片按可见行数)。 */
  total?: number;
}

export interface PagerOptions extends PagerState {
  /** 「条/页」文案。 */
  pageSizeLabel: string;
  /** 页大小切换,缺省 `true`。 */
  showSizeChanger?: boolean;
  pageSizeOptions?: readonly number[];
  /** 本地分页:小号、只有一页时隐藏。 */
  local?: boolean;
}

const PLACEMENT: NonNullable<TablePaginationConfig["placement"]> = ["bottomEnd"];
const LOCAL_PAGER: Pick<TablePaginationConfig, "size" | "hideOnSinglePage"> = { size: "small", hideOnSinglePage: true };

/** 表格分页器配置。 */
export function tablePager(options: PagerOptions): TablePaginationConfig {
  const { current, pageSize, total, local = false, showSizeChanger = true } = options;
  return {
    current,
    pageSize,
    ...(total === undefined ? {} : { total }),
    ...pagerConfig(options.pageSizeLabel, options.pageSizeOptions),
    showSizeChanger,
    placement: PLACEMENT,
    ...(local ? LOCAL_PAGER : {}),
  };
}

/** 卡片分页:与表格分页读同一组数字。 */
export function cardsPager(state: PagerState, onChange: (page: number, pageSize: number) => void): TableCardsPagination {
  return state.total === undefined
    ? { current: state.current, pageSize: state.pageSize, onChange }
    : { current: state.current, pageSize: state.pageSize, total: state.total, onChange };
}

/** 服务端分页的页码 / 页大小 / 总数:已加载的页优先,还没有页时取查询状态(`DataTable` 表格与卡片共用)。 */
export function serverPagerState<T extends object>(page: Page<T> | null, query: TableQuery): Required<PagerState> {
  if (!page) return { current: query.query.page, pageSize: query.query.pageSize, total: 0 };
  return { current: page.page, pageSize: page.pageSize, total: page.total };
}

/** 服务端分页的翻页 / 改页大小 → 一个查询 patch(改页大小回第 1 页)。 */
export function pageChangePatch(currentSize: number, page: number, pageSize: number): { page: number; pageSize?: number } {
  return pageSize !== currentSize ? { pageSize, page: 1 } : { page };
}

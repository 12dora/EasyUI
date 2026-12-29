import type { TablePaginationConfig } from "antd/es/table";

import { PAGE_SIZE_OPTIONS } from "./table-query";

/** 表格分页器的共享配置(页容量选择 + 「条/页」文案):`DataTable` 与 `ListPagination` 同源,两处分页器观感一致。 */
export function pagerConfig(
  pageSizeLabel: string,
  pageSizeOptions?: readonly number[],
): Pick<TablePaginationConfig, "showSizeChanger" | "pageSizeOptions" | "locale"> {
  return {
    showSizeChanger: true,
    pageSizeOptions: [...(pageSizeOptions ?? PAGE_SIZE_OPTIONS)],
    locale: { items_per_page: pageSizeLabel },
  };
}

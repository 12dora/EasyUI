/** ListPagination 的双语默认文案(纯数据,不拉 antd)。 */
import type { BilingualLabels } from "../label-locale";
import { TABLE_LABEL_CATALOG } from "../table/table-labels";

export interface ListPaginationLabels {
  /** 页容量选择里的「条/页」后缀;缺省与表格分页器同源。 */
  pageSize: string;
  /** `showTotal` 为 true 时的总数文案。 */
  total: (total: number) => string;
  /** 分页导航的可访问名称。 */
  navigation: string;
  /** 跳页输入:前缀 / 后缀 / 确认按钮。 */
  jumpTo: string;
  jumpPage: string;
  jumpConfirm: string;
  /** 上一页 / 下一页按钮与向前 / 向后跳页按钮的名称。 */
  prevPage: string;
  nextPage: string;
  prev5: string;
  next5: string;
  prev3: string;
  next3: string;
  /** 页容量选择器的可访问名称。 */
  pageSizeSelect: string;
}

export const LIST_PAGINATION_LABEL_CATALOG: BilingualLabels<ListPaginationLabels> = {
  name: "list-pagination",
  "zh-CN": {
    pageSize: TABLE_LABEL_CATALOG["zh-CN"].pageSize,
    total: (total) => `共 ${total} 条`,
    navigation: "分页",
    jumpTo: "跳至",
    jumpPage: "页",
    jumpConfirm: "确定",
    prevPage: "上一页",
    nextPage: "下一页",
    prev5: "向前 5 页",
    next5: "向后 5 页",
    prev3: "向前 3 页",
    next3: "向后 3 页",
    pageSizeSelect: "每页条数",
  },
  en: {
    pageSize: TABLE_LABEL_CATALOG.en.pageSize,
    total: (total) => `${total} items`,
    navigation: "Pagination",
    jumpTo: "Go to",
    jumpPage: "Page",
    jumpConfirm: "Confirm",
    prevPage: "Previous page",
    nextPage: "Next page",
    prev5: "Previous 5 pages",
    next5: "Next 5 pages",
    prev3: "Previous 3 pages",
    next3: "Next 3 pages",
    pageSizeSelect: "Items per page",
  },
};

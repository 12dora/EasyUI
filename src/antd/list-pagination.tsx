"use client";

/**
 * 非表格列表(卡片列表、搜索结果)的分页器:与表格分页器同一套配置与文案(页容量选择、「条/页」),
 * 缺省紧凑尺寸,靠右。受控:`page` / `pageSize` / `total` 由宿主给,`onChange(page, pageSize)` 里改页码或页容量。
 *
 *   <ListPagination page={page} pageSize={pageSize} total={total} onChange={(next, size) => load(next, size)} testId="results-pagination" />
 *
 * `hideOnSinglePage`(缺省 true):总数不超过一页时整个不渲染。`disabled` 整体禁用(重新加载期间;根 `<nav>` 带 `aria-disabled` 与 `inert`,不再是 tab 停靠点);
 * `showTotal` 为 true 显示「共 N 条」,也可给 `(total, range) => ReactNode`;`simple` 简洁模式;
 * `showSizeChanger`(缺省 true)与 `showQuickJumper`(缺省 false)开关页容量选择与跳页。
 * 文案缺省取 `LIST_PAGINATION_LABEL_CATALOG`(页容量后缀同表格文案),`labels` 逐键覆盖;根为 `<nav>`,可访问名称取 `labels.navigation`。
 */

import { Pagination, type PaginationProps } from "antd";
import type { ReactNode } from "react";

import { ANTD_CONTROL_SIZE } from "../control-size-tokens";
import type { ControlSize } from "../control-size";
import type { UiLocale } from "../label-locale";
import { pagerConfig } from "../table/table-pager";
import { useDefaultLabels } from "../use-default-labels";
import { HALF_HEIGHT_CLASS } from "./field-half-height";
import { LIST_PAGINATION_LABEL_CATALOG, type ListPaginationLabels } from "./list-pagination-labels";

export type { ListPaginationLabels };

export interface ListPaginationProps {
  /** 当前页,从 1 起。 */
  page: number;
  pageSize: number;
  /** 总条数。 */
  total: number;
  /** 翻页或改页容量(改页容量时 `page` 为 antd 重算后的页码)。 */
  onChange: (page: number, pageSize: number) => void;
  /** 页容量选项;缺省与表格相同。 */
  pageSizeOptions?: readonly number[];
  /** 缺省 `sm`(与表格分页器同为紧凑);`2xs` 与表单控件同样带 `easy-size-2xs` 根类。 */
  size?: ControlSize;
  /** 总数不超过一页时不渲染;缺省 true。 */
  hideOnSinglePage?: boolean;
  /** 整体禁用(如重新加载期间):根带 `aria-disabled` 与 `inert`,键盘与读屏都跳过。 */
  disabled?: boolean;
  /** `true` 显示总数文案(`labels.total`);函数自定义渲染。 */
  showTotal?: boolean | ((total: number, range: [number, number]) => ReactNode);
  /** 简洁模式(上一页 / 页码输入 / 下一页)。 */
  simple?: boolean;
  /** 页容量选择;缺省 true。 */
  showSizeChanger?: boolean;
  /** 跳页输入;缺省 false。 */
  showQuickJumper?: boolean;
  testId?: string;
  className?: string;
  labels?: Partial<ListPaginationLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
}

function totalRenderer(showTotal: ListPaginationProps["showTotal"], text: ListPaginationLabels): PaginationProps["showTotal"] {
  if (typeof showTotal === "function") return showTotal;
  return showTotal ? (count) => text.total(count) : undefined;
}

/** antd 分页器文案键 ← 本件目录:组件 `locale` 不同于 antd provider 语言时,跳页 / 翻页按钮名称也跟组件走。 */
function paginationLocale(text: ListPaginationLabels): PaginationProps["locale"] {
  return {
    items_per_page: text.pageSize,
    jump_to: text.jumpTo,
    jump_to_confirm: text.jumpConfirm,
    page: text.jumpPage,
    prev_page: text.prevPage,
    next_page: text.nextPage,
    prev_5: text.prev5,
    next_5: text.next5,
    prev_3: text.prev3,
    next_3: text.next3,
    page_size: text.pageSizeSelect,
  };
}

function paginationClass(size: ControlSize): string | undefined {
  return size === "2xs" ? HALF_HEIGHT_CLASS : undefined;
}

export function ListPagination(props: ListPaginationProps) {
  const { page, pageSize, total, onChange, pageSizeOptions, size = "sm", hideOnSinglePage = true, showSizeChanger = true, testId, className, labels, locale } = props;
  const text = useDefaultLabels(LIST_PAGINATION_LABEL_CATALOG, labels, locale);
  if (hideOnSinglePage && total <= pageSize) return null;
  return (
    <nav aria-label={text.navigation} aria-disabled={props.disabled || undefined} inert={props.disabled} className={`eui-list-pagination flex justify-end${className ? ` ${className}` : ""}`} data-test-id={testId}>
      <Pagination
        {...pagerConfig(text.pageSize, pageSizeOptions)}
        locale={paginationLocale(text)}
        showSizeChanger={showSizeChanger}
        showQuickJumper={props.showQuickJumper}
        showTotal={totalRenderer(props.showTotal, text)}
        simple={props.simple}
        disabled={props.disabled}
        className={paginationClass(size)}
        current={page}
        pageSize={pageSize}
        total={total}
        size={ANTD_CONTROL_SIZE[size]}
        onChange={onChange}
      />
    </nav>
  );
}

"use client";

/**
 * `TableCards` 的卡片流、加载骨架与简版分页器。
 *
 * 父组件每次渲染(检索框打字、宿主状态变化)都会走到这里;卡片本身(`TableCard`)是 `memo` 的,
 * `renderCard` 与每行的行属性按行缓存,于是没变的卡片不重画。
 * 不给卡片加 `content-visibility: auto`:逐卡读取布局(巡检、滚动定位)时会逐张强制排版,长列表反而更慢,且会裁掉卡内浮层。
 * 顶层行数超过 `AUTO_VIRTUAL_ROWS`(与桌面表格自动虚拟同一阈值)时 `CardsList` 改为窗口渲染:只挂滚动口附近的卡片;
 * 不超过时 DOM 与逐行全挂完全一致(同一个 `<ul>`,跨过阈值不重挂)。
 */

import { Pagination } from "antd";
import type { TableProps } from "antd/es/table";
import { useCallback, type ReactNode } from "react";

import { EmptyState } from "../primitives/empty-state";
import type { RowElementProps } from "./row-activation";
import { TableCard } from "./table-cards-card";
import { rowKeyOf, type CardColumns, type CardRowKey } from "./table-cards-columns";
import type { CardsSelection } from "./table-cards-selection";
import { CardBranch, type CardTree } from "./table-cards-tree";
import { CardsList } from "./table-cards-windowed";
import { AUTO_VIRTUAL_ROWS } from "./table-virtual";
import type { TableCardsPagination } from "./table-cards";

export interface CardsBodyProps<T extends object> {
  testId: string;
  cardsId: string;
  rows: readonly T[];
  keys: Map<T, CardRowKey>;
  columns: CardColumns<T>;
  selection: CardsSelection<T> | null;
  selectLabel: string;
  emptyLabel: string;
  empty?: ReactNode;
  loading: boolean;
  tree: CardTree<T>;
  rowKey: TableProps<T>["rowKey"];
  hideEmpty: boolean;
  /** 分页中(一页至多几十张卡)。 */
  paged: boolean;
  classOf: (record: T, index: number, depth: number) => string;
  rowPropsOf: (record: T, index: number) => RowElementProps;
  /** 见 `TableCards` 的 `cellsVersion`。 */
  cellsVersion?: unknown;
  /** 允许窗口渲染;行拖拽排序时为 `false`(落点按全部同级卡片算,必须全挂)。 */
  windowable: boolean;
}

/** 渲染一张卡的函数:只随卡片共用的输入变,父组件普通重渲染不换身份。 */
function useRenderCard<T extends object>(props: CardsBodyProps<T>) {
  const { columns, cardsId, selection, selectLabel, hideEmpty, classOf, rowPropsOf, cellsVersion } = props;
  return useCallback(
    (item: T, itemIndex: number, itemKey: CardRowKey, toggle: ReactNode, depth: number) => (
      <TableCard
        record={item}
        index={itemIndex}
        rowKeyValue={itemKey}
        columns={columns}
        testId={cardsId}
        // 子卡片不带选择框:全选 / 计数只按顶层行算。
        selection={depth > 0 ? null : selection}
        selectLabel={selectLabel}
        toggle={toggle}
        hideEmpty={hideEmpty}
        depth={depth}
        className={classOf(item, itemIndex, depth)}
        rowProps={rowPropsOf(item, itemIndex)}
        version={cellsVersion}
      />
    ),
    [columns, cardsId, selection, selectLabel, hideEmpty, classOf, rowPropsOf, cellsVersion],
  );
}

/**
 * 卡片流本身。空列表落到与表格共用的那个空状态(test id 也还是 `<testId>-empty`),但
 * **正在加载时不许出空状态** —— 首屏还没拿到数据就告诉用户"暂无数据"是假话,表格那边
 * antd 也是用 loading 遮罩盖住的。
 */
export function CardsBody<T extends object>(props: CardsBodyProps<T>) {
  const { testId, cardsId, rows, keys, emptyLabel, empty, loading, tree, rowKey } = props;
  const renderCard = useRenderCard(props);
  const keyOf = useCallback((child: T, childIndex: number) => rowKeyOf(rowKey, child, childIndex), [rowKey]);
  if (rows.length === 0 && loading) return <CardsSkeleton testId={cardsId} />;
  if (rows.length === 0) {
    return empty ?? <EmptyState size="compact" title={emptyLabel} testId={`${testId}-empty`} />;
  }
  const renderRow = (record: T, index: number) => (
    <CardBranch<T>
      key={String(keys.get(record) ?? index)}
      record={record}
      index={index}
      depth={0}
      rowKeyValue={keys.get(record) ?? index}
      tree={tree}
      keyOf={keyOf}
      renderCard={renderCard}
    />
  );
  return <CardsList<T> rows={rows} keys={keys} renderRow={renderRow} windowed={props.windowable && rows.length > AUTO_VIRTUAL_ROWS} />;
}

/** 加载占位:三张空卡,和真实卡片一样高,避免列表在加载结束时整块跳动。 */
function CardsSkeleton({ testId }: { testId: string }) {
  return (
    <div className="flex flex-col gap-2" data-test-id={`${testId}-loading`} aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <div key={index} className="paper-card p-3">
          <div className="animate-shimmer h-4 w-1/2 rounded-[calc(var(--radius-control)+1px)]" />
          <div className="animate-shimmer mt-2 h-3 w-3/4 rounded-[calc(var(--radius-control)+1px)]" />
        </div>
      ))}
    </div>
  );
}

interface PagerProps {
  testId: string;
  pagination: false | TableCardsPagination;
  /** 本地可见行数,服务端分页(带 `total`)时用不到。 */
  visible: number;
}

/**
 * 底部居中的简版分页。
 *
 * 本地分页(没有 `total`)时一页放得下就整个不出现,和 `ClientTable` 的 `hideOnSinglePage`
 * 同义;服务端分页(有 `total`)则始终显示 —— 桌面的 `DataTable` 也从不隐藏分页器,页码是
 * 那张表的状态的一部分。
 */
export function CardsPager({ testId, pagination, visible }: PagerProps) {
  if (!pagination) return null;
  const server = pagination.total !== undefined;
  const total = pagination.total ?? visible;
  if (!server && total <= pagination.pageSize) return null;
  // 本地分页的页码夹到当前(筛选后)的末页,与卡片切片同一口径。
  const current = server ? pagination.current : Math.min(pagination.current, Math.ceil(total / pagination.pageSize));
  return (
    <div className="mt-3 flex justify-center" data-test-id={`${testId}-pagination`}>
      <Pagination
        size="small"
        simple
        current={current}
        pageSize={pagination.pageSize}
        total={total}
        onChange={(page, pageSize) => pagination.onChange(page, pageSize)}
      />
    </div>
  );
}

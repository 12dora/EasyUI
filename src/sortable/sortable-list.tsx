"use client";

/**
 * 纵向拖动排序列表 —— 不引第三方拖拽库,与表格的 `sortable` 同一套模型。
 *
 * - **拖柄**:每项行首一个拖柄按钮;指针用 Pointer Events + `setPointerCapture`(鼠标、触屏、触控笔同一套),
 *   越过 4px 才算开始拖;触屏只能从拖柄开始,项上其余位置照常滚动页面。
 * - **键盘**:拖柄上空格 / 回车拿起,↑↓ 移动,空格 / 回车放下,Esc 取消;每一步经读屏播报。
 * - **紧凑版式**(`compact`,缺省跟 `useCompactLayout()`):拖柄换成项尾的上移 / 下移两个按钮。
 * - **外观**(`variant`):缺省 `card` 每项一张带边框的卡片、项间 8px;`compact` 是浮层里的紧凑行
 *   (28px 行高、无边框、悬停底色、项间无间距,拖柄 20px 框),如列设置。
 * - **动效**:动效全开时拖动中其余项位移让位;`motion` 为 `subtle` / `none` 或系统减少动态时不位移,只画插入线。
 * - 列表不自己改顺序:`onReorder` 里宿主更新 `items`(或保存后重载)才生效。
 */

import type { ReactNode } from "react";

import { cn } from "../primitives/description-list-classes";
import { useCompactLayout } from "../primitives/use-compact-layout";
import { Icon } from "../icons/icon";
import { SORT_HANDLE_CLASS, SORT_HANDLE_COMPACT_CLASS } from "./sortable-handle";
import type { SortRowState } from "./sortable-model";
import { SortMoveButtons } from "./sortable-move-buttons";
import { SortableScope, type SortableScopeProps } from "./sortable-scope";
import { useSortableRow } from "./use-sortable-row";

export interface SortableItemContext {
  /** 在 `items` 里的下标。 */
  index: number;
  /** 拖拽中的外观状态(`dragging` / `before` / `after` / null)。 */
  state: SortRowState;
}

export interface SortableListProps<T> extends Omit<SortableScopeProps, "children"> {
  items: readonly T[];
  /** 每项的 key(`onReorder` 收到的就是它)。 */
  itemKey: (item: T) => string;
  /** 项的内容(拖柄 / 上移下移由列表画在两侧)。 */
  renderItem: (item: T, context: SortableItemContext) => ReactNode;
  /** 紧凑版式:上移 / 下移按钮替代拖柄。缺省跟 `CompactLayoutProvider` / 视口。 */
  compact?: boolean;
  /** 项外观:`card`(缺省,带边框的卡片,项间 8px)/ `compact`(浮层里的 28px 紧凑行,悬停底色,项间无间距)。 */
  variant?: SortableListVariant;
  className?: string;
  "aria-label"?: string;
}

export type SortableListVariant = "card" | "compact";

/** 每种外观的列表、项与拖柄样式。 */
const VARIANT_CLASS: Record<SortableListVariant, { list: string; item: string; handle: string }> = {
  card: {
    list: "flex flex-col gap-2",
    item: "flex items-center gap-2 rounded-[var(--radius-control)] border border-hairline bg-paper px-3 py-2 text-body text-ink",
    handle: SORT_HANDLE_CLASS,
  },
  compact: {
    list: "flex flex-col",
    item: "flex items-center gap-1 rounded-[var(--radius-control)] bg-paper px-2 py-1 text-body text-ink hover:bg-ink/[0.04]",
    handle: SORT_HANDLE_COMPACT_CLASS,
  },
};

/** 不位移时:被拖的项变淡,落点项上 / 下沿画插入线。位移时:被拖的项浮起。 */
const LINE_STATE_CLASS = {
  dragging: "opacity-50",
  before: "shadow-[inset_0_2px_0_0_rgb(var(--amber))]",
  after: "shadow-[inset_0_-2px_0_0_rgb(var(--amber))]",
} as const;

function stateClass(state: SortRowState, displacing: boolean): string | undefined {
  if (!state) return undefined;
  if (displacing) return state === "dragging" ? "shadow-raised" : undefined;
  return LINE_STATE_CLASS[state];
}

interface ItemProps<T> {
  item: T;
  rowKey: string;
  index: number;
  compact: boolean;
  variant: SortableListVariant;
  renderItem: SortableListProps<T>["renderItem"];
}

function SortableListItem<T>({ item, rowKey, index, compact, variant, renderItem }: ItemProps<T>) {
  const row = useSortableRow(rowKey);
  const classes = VARIANT_CLASS[variant];
  return (
    <li {...row.rowProps} className={cn(classes.item, stateClass(row.state, row.displacing))}>
      {compact ? null : (
        <button type="button" className={classes.handle} {...row.handleProps}>
          <Icon glyph="gripVertical" size={14} />
        </button>
      )}
      <div className="min-w-0 flex-1">{renderItem(item, { index, state: row.state })}</div>
      {compact ? <SortMoveButtons rowKey={rowKey} /> : null}
    </li>
  );
}

export function SortableList<T>({ items, itemKey, renderItem, compact, variant = "card", className, "aria-label": ariaLabel, ...scope }: SortableListProps<T>) {
  const layoutCompact = useCompactLayout();
  const buttons = compact ?? layoutCompact;
  return (
    <SortableScope {...scope}>
      <ul className={cn(VARIANT_CLASS[variant].list, className)} aria-label={ariaLabel} data-test-id={scope.testId}>
        {items.map((item, index) => {
          const rowKey = itemKey(item);
          return <SortableListItem key={rowKey} item={item} rowKey={rowKey} index={index} compact={buttons} variant={variant} renderItem={renderItem} />;
        })}
      </ul>
    </SortableScope>
  );
}

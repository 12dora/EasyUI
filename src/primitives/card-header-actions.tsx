"use client";

import { useLayoutEffect, useRef, useState } from "react";

import { useHeaderFilters, useHeaderStatus, useHeaderToolbar } from "./block-header";
import {
  INLINE_ACTIONS_GAP_PX,
  INLINE_ACTIONS_MENU_PX,
  InlineActionButton,
  InlineActionsMeasure,
  LazyInlineOverflowMenu,
  MAX_VISIBLE_INLINE_ACTIONS,
  inlineActionsSignature,
  measuredElementWidth,
  remPx,
  splitInlineActions,
  useClearHandoffWhenIdle,
  visibleInlineActionCount,
  type InlineAction,
  type OverflowHandoff,
  type OverflowMenuProps,
} from "./inline-actions";
import { useElementSize } from "./use-element-size";

export type { OverflowHandoff };

/**
 * 卡片 / 分区标题带右侧动作:同一规格(xs),不换行;缺省文字链接(`variant="link"`,跳转:「查看全部」),
 * 卡片命令用 `variant="outline"`(白底 + 发丝描边,同高:「新建」「全部审核并制单」)。标题带没有填充主按钮 —— 强调由位置决定(UI-RULES §4)。
 * 超过 2 个、或标题行剩余宽度放不下时收进「⋯」;窄到一个文字按钮都放不下时全部进菜单。
 */
export interface CardHeaderAction extends Omit<InlineAction, "variant"> {
  /** 缺省 `"link"`(文字链接);`"outline"` = 白底 + 发丝描边按钮(「新建」类主入口),与链接同高。`danger` 优先。收进「⋯」后都是普通菜单项。 */
  variant?: "link" | "outline";
}

export interface CardHeaderActionsProps {
  items: readonly CardHeaderAction[];
  testId?: string;
  /**
   * 「⋯」的交接记录(库内接线用):标题带动作槽按需加载前的占位与加载后的成品共用一份,
   * 占位上点过「⋯」,成品到达后菜单直接展开。缺省各实例自带一份。
   */
  handoff?: OverflowHandoff;
}

export type HeaderOverflowMenuProps = OverflowMenuProps;

/** 标题组 `min-w-[min(100%,12rem)]` 的 12rem,按根字号换算。 */
const HEADING_MIN_REM = 12;
/** 长标题可省略:在 12rem 下限之上再留一段可见标题(约 4 字),超出不预留。 */
const TITLE_MIN_VISIBLE_REM = 4;

export function splitHeaderActions(items: readonly CardHeaderAction[], visibleCount: number): { visible: readonly CardHeaderAction[]; overflow: readonly CardHeaderAction[] } {
  return splitInlineActions(items, visibleCount, MAX_VISIBLE_INLINE_ACTIONS);
}

/** 标题行剩余宽度里能露出几个文字按钮(0 = 全部进「⋯」)。量不到宽度时不要调用,由调用方回退到最多 2 个。 */
export function visibleHeaderActionCount(widths: readonly number[], menuWidth: number, gap: number, budget: number): number {
  return visibleInlineActionCount(widths, menuWidth, gap, budget, MAX_VISIBLE_INLINE_ACTIONS);
}

function headingFloorPx(): number {
  return remPx(HEADING_MIN_REM);
}

/** 标题组预留:至少 12rem(可见标题),至多再加一段可省略标题;长标题不按全文宽预留。 */
function headingNeedWidth(heading: HTMLElement, rowWidth: number): number {
  const floor = Math.min(headingFloorPx(), rowWidth);
  const cap = Math.min(rowWidth, floor + remPx(TITLE_MIN_VISIBLE_REM));
  return Math.min(cap, Math.max(headingContentWidth(heading), floor));
}

function headingContentWidth(heading: HTMLElement): number {
  const children = Array.from(heading.children) as HTMLElement[];
  if (children.length === 0) return heading.scrollWidth;
  let width = 0;
  children.forEach((child, index) => {
    if (index > 0) width += INLINE_ACTIONS_GAP_PX;
    const part = child.getAttribute("data-part") ?? "";
    width += part.endsWith("-title") ? child.scrollWidth : child.getBoundingClientRect().width;
  });
  return width;
}

function keepRowWidth(size: { width: number }, previous: number | undefined): number {
  return size.width > 0 ? size.width : (previous ?? 0);
}

function slotNeedWidth(slot: HTMLElement | null): number {
  if (!slot) return 0;
  const width = slot.getBoundingClientRect().width;
  return width > 0 ? width + INLINE_ACTIONS_GAP_PX : 0;
}

interface RowSlots {
  row: HTMLElement | null;
  heading: HTMLElement | null;
  filters: HTMLElement | null;
  toolbar: HTMLElement | null;
  status: HTMLElement | null;
}

function foldVisibleCount(host: HTMLElement, slots: RowSlots, rowWidth: number, itemCount: number): number {
  const fallback = Math.min(MAX_VISIBLE_INLINE_ACTIONS, itemCount);
  if (rowWidth <= 0 || !slots.heading) return fallback;
  const measure = host.querySelector("[data-part='header-actions-measure']");
  if (!(measure instanceof HTMLElement)) return fallback;
  const widths = Array.from(measure.querySelectorAll("[data-part='header-actions-measure-item']"), (node) => node.getBoundingClientRect().width);
  const menu = measuredElementWidth(measure.querySelector("[data-part='header-actions-measure-menu']"), INLINE_ACTIONS_MENU_PX);
  const reserved =
    headingNeedWidth(slots.heading, rowWidth) +
    slotNeedWidth(slots.filters) +
    slotNeedWidth(slots.toolbar) +
    slotNeedWidth(slots.status) +
    INLINE_ACTIONS_GAP_PX;
  return visibleHeaderActionCount(widths, menu, INLINE_ACTIONS_GAP_PX, rowWidth - reserved);
}

function queryDirectSlot(parent: HTMLElement | null, suffix: string): HTMLElement | null {
  return parent ? parent.querySelector<HTMLElement>(`:scope > [data-part$='${suffix}']`) : null;
}

function resolveRowElements(
  host: HTMLElement | null,
  contextFilters: HTMLElement | null,
  contextToolbar: HTMLElement | null,
  contextStatus: HTMLElement | null,
): RowSlots {
  const row = host?.closest<HTMLElement>("[data-part$='-row']") ?? null;
  const trailing = queryDirectSlot(row, "-trailing");
  return {
    row,
    heading: queryDirectSlot(row, "-heading"),
    filters: contextFilters ?? queryDirectSlot(row, "-filters"),
    toolbar: contextToolbar ?? queryDirectSlot(trailing, "-toolbar"),
    status: contextStatus ?? queryDirectSlot(trailing, "-status"),
  };
}

function useSlotWidth(node: HTMLElement | null): number {
  return useElementSize(node, { axis: "width", box: "border", select: keepRowWidth }) ?? 0;
}

function useFoldedHeaderActions(host: HTMLElement | null, items: readonly CardHeaderAction[]): number {
  const slots = resolveRowElements(host, useHeaderFilters(), useHeaderToolbar(), useHeaderStatus());
  const { row, heading, filters, toolbar, status } = slots;
  const rowWidth = useSlotWidth(row);
  const headingWidth = useSlotWidth(heading);
  const filtersWidth = useSlotWidth(filters);
  const toolbarWidth = useSlotWidth(toolbar);
  const statusWidth = useSlotWidth(status);
  const itemCount = items.length;
  const signature = inlineActionsSignature(items);
  const [visibleCount, setVisibleCount] = useState(() => Math.min(MAX_VISIBLE_INLINE_ACTIONS, itemCount));
  useLayoutEffect(() => {
    if (!host || !row) return;
    const width = row.getBoundingClientRect().width || rowWidth;
    void headingWidth;
    void filtersWidth;
    void toolbarWidth;
    void statusWidth;
    const next = foldVisibleCount(host, { row, heading, filters, toolbar, status }, width, itemCount);
    setVisibleCount((current) => (current === next ? current : next));
  }, [host, row, heading, filters, toolbar, status, rowWidth, headingWidth, filtersWidth, toolbarWidth, statusWidth, itemCount, signature]);
  return Math.min(visibleCount, MAX_VISIBLE_INLINE_ACTIONS, itemCount);
}

/**
 * 标题带动作槽:可见动作为小文字按钮,溢出进 ActionMenu。
 * 量标题行剩余宽度(行宽 − 标题组预留 − filters − toolbar − status − 间距),不够则少露、直至全部进「⋯」。
 * 标题组 / filters / toolbar / status ResizeObserver 变化时重测;预留封顶 12rem + 一段可见标题。
 */
export function CardHeaderActions({ items, testId, handoff: sharedHandoff }: CardHeaderActionsProps) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const ownHandoff = useRef<OverflowHandoff>({ open: false, focus: false }).current;
  const handoff = sharedHandoff ?? ownHandoff;
  const visibleCount = useFoldedHeaderActions(host, items);
  const { visible, overflow } = splitHeaderActions(items, visibleCount);
  useClearHandoffWhenIdle(handoff, overflow.length > 0);
  if (items.length === 0) return null;
  return (
    <div ref={setHost} className="relative min-w-0 overflow-hidden">
      <div className="flex flex-nowrap items-center justify-end gap-2" data-part="header-actions" data-visible={visible.length} data-test-id={testId}>
        {visible.map((item) => (
          <InlineActionButton key={item.key} item={item} />
        ))}
        {overflow.length > 0 ? <LazyInlineOverflowMenu items={overflow} testId={testId ? `${testId}-more` : undefined} handoff={handoff} /> : null}
      </div>
      <InlineActionsMeasure items={items} kind="header" />
    </div>
  );
}

export { isCardHeaderActionList } from "./card-header-actions-lazy";

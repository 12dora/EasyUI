"use client";

import { useContext, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { BUTTON_LABEL_CAP_CLASS } from "./button-classes";
import {
  INLINE_ACTIONS_MENU_PX,
  InlineActionButton,
  InlineActionsMeasure,
  LazyInlineOverflowMenu,
  MAX_VISIBLE_INLINE_ACTIONS,
  ROW_ACTIONS_GAP_PX,
  inlineActionsSignature,
  inlineActionsSlotWidth,
  measuredElementWidth,
  remPx,
  splitInlineActions,
  useClearHandoffWhenIdle,
  visibleInlineActionCount,
  type OverflowHandoff,
} from "./inline-actions";
import { LIST_ROW_ACTIONS_BAR_CLASS, LIST_ROW_ACTIONS_CELL_CLASS, ListActionsContext, type ListRowActionsCellProps } from "./list-row-actions";
import { LIST_SIZE_CLASS } from "./list-row-leading";
import { useElementSize } from "./use-element-size";

/**
 * 列表行操作格的成品(按需分包,由 `list-row-actions.tsx` 的 `ListRowActionsCell` 懒加载):
 * 按钮、测宽副本、「⋯」溢出与列表级列宽上报都在这里,`./primitives/list-row` 首屏只带占位格。
 */

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** 行主区（标题 + 辅助信息 + trailing）在窄容器下的最低预留宽（12rem 或行宽一半取小）。 */
const ROW_BODY_MIN_REM = 12;
/** 操作列左侧 1px 发丝分隔线 + `pl-3`（12px）内边距。 */
const ACTIONS_DIVIDER_PAD_PX = 13;
/** 行网格列间距 `gap-x-3`（12px）+ 分隔线与内边距（13px）。 */
const ACTIONS_CHROME_PX = 12 + ACTIONS_DIVIDER_PAD_PX;

function keepWidth(size: { width: number }, previous: number | undefined): number {
  return size.width > 0 ? size.width : (previous ?? 0);
}

interface MeasureResult {
  visibleCount: number;
  neededCellWidth: number;
}

/** 按行宽与隐藏测宽副本算出本行可见按钮数与动作列所需宽度。 */
function computeRowActionsLayout(host: HTMLElement, rowWidth: number, itemCount: number): MeasureResult {
  const fallback = Math.min(MAX_VISIBLE_INLINE_ACTIONS, itemCount);
  const measure = host.querySelector("[data-part='list-row-actions-measure']");
  if (!(measure instanceof HTMLElement)) return { visibleCount: fallback, neededCellWidth: 0 };
  const widths = Array.from(measure.querySelectorAll("[data-part='list-row-actions-measure-item']"), (node) => node.getBoundingClientRect().width);
  const measured = widths.some((width) => width > 0);
  if (!measured) return { visibleCount: fallback, neededCellWidth: 0 };
  const menu = measuredElementWidth(measure.querySelector("[data-part='list-row-actions-measure-menu']"), INLINE_ACTIONS_MENU_PX);
  let visibleCount = fallback;
  if (rowWidth > 0) {
    const bodyReserve = Math.min(remPx(ROW_BODY_MIN_REM), Math.floor(rowWidth * 0.5));
    const budget = rowWidth - bodyReserve - ACTIONS_CHROME_PX;
    visibleCount = visibleInlineActionCount(widths, menu, ROW_ACTIONS_GAP_PX, budget, MAX_VISIBLE_INLINE_ACTIONS);
  }
  const slotWidth = inlineActionsSlotWidth(visibleCount, widths, menu, ROW_ACTIONS_GAP_PX);
  const neededCellWidth = slotWidth > 0 ? Math.ceil(slotWidth) + ACTIONS_DIVIDER_PAD_PX : 0;
  return { visibleCount, neededCellWidth };
}

/**
 * 列表行右侧操作格：位于行链接 / 行按钮之外，垂直居中，左侧 1px 发丝分隔线配对称留白（左 `gap-x-3`、右 `pl-3`），
 * 高度与行正文对齐（不延伸进 `below`）。最多露出 2 个 `xs` 按钮，超出或窄宽收进「⋯」。
 * 行宽走全库共用的一个 ResizeObserver(`shared`),长列表不为每行单独建观察器。
 */
export function ListRowActionsCellView({ items, size, testId, handoff: sharedHandoff }: ListRowActionsCellProps & { handoff?: OverflowHandoff }) {
  const registry = useContext(ListActionsContext);
  const rowId = useId();
  const [host, setHost] = useState<HTMLElement | null>(null);
  const ownHandoff = useRef<OverflowHandoff>({ open: false, focus: false }).current;
  const handoff = sharedHandoff ?? ownHandoff;
  const rowEl = host?.closest<HTMLElement>("[data-part='list-row']") ?? null;
  const rowWidth = useElementSize(rowEl, { axis: "width", box: "border", select: keepWidth, shared: true }) ?? 0;
  const itemCount = items.length;
  const signature = inlineActionsSignature(items);
  const [visibleCount, setVisibleCount] = useState(() => Math.min(MAX_VISIBLE_INLINE_ACTIONS, itemCount));

  useIsomorphicLayoutEffect(() => {
    if (!host) return;
    const width = rowEl?.getBoundingClientRect().width || rowWidth;
    const layout = computeRowActionsLayout(host, width, itemCount);
    setVisibleCount((current) => (current === layout.visibleCount ? current : layout.visibleCount));
    registry.report(rowId, layout.neededCellWidth);
  }, [host, rowEl, rowWidth, itemCount, signature, registry, rowId]);

  useIsomorphicLayoutEffect(() => () => registry.report(rowId, null), [registry, rowId]);

  const { visible, overflow } = splitInlineActions(items, visibleCount, MAX_VISIBLE_INLINE_ACTIONS);
  useClearHandoffWhenIdle(handoff, overflow.length > 0);

  return (
    <div ref={setHost} className={`${LIST_ROW_ACTIONS_CELL_CLASS} ${LIST_SIZE_CLASS[size].row}`} data-part="list-row-actions-cell">
      <div
        className={`${LIST_ROW_ACTIONS_BAR_CLASS} ${BUTTON_LABEL_CAP_CLASS}`}
        data-part="list-row-actions"
        data-visible={visible.length}
        data-test-id={testId ? `${testId}-actions` : undefined}
      >
        {visible.map((item) => (
          <InlineActionButton key={item.key} item={item} />
        ))}
        {overflow.length > 0 ? <LazyInlineOverflowMenu items={overflow} testId={testId ? `${testId}-actions-more` : undefined} handoff={handoff} /> : null}
      </div>
      <InlineActionsMeasure items={items} kind="listRow" capLabel />
    </div>
  );
}

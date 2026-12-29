"use client";

import { useLayoutEffect, useState, type CSSProperties, type RefObject } from "react";
import { useElementSize } from "./use-element-size";

/** 两个元素是否在同一行:竖向区间相交(行间距让不同行永不相交;高度不同的控件居中对齐也算同行)。 */
function sameLine(a: Element | null, b: Element | null): boolean {
  if (!a || !b) return false;
  const ra = a.getBoundingClientRect();
  const rb = b.getBoundingClientRect();
  return ra.top < rb.bottom && rb.top < ra.bottom;
}

/** 父行的列间距(px);`normal` 等非数值按 0。 */
function columnGap(parent: HTMLElement): number {
  const gap = Number.parseFloat(getComputedStyle(parent).columnGap);
  return Number.isFinite(gap) ? gap : 0;
}

/** 收起状态下,分隔线(1px + 一份间距)放回去后下一枚胶囊仍留在本行。 */
function fitsExpanded(next: Element, parent: HTMLElement, gap: number): boolean {
  const padding = Number.parseFloat(getComputedStyle(parent).paddingRight) || 0;
  return next.getBoundingClientRect().right + gap + 1 <= parent.getBoundingClientRect().right - padding;
}

interface SeparatorState {
  visible: boolean;
  /** 收起 = 负外边距抵掉自身 1px 与其后一份间距,不再占位。 */
  collapsed: boolean;
  gap: number;
}

/** 依据当前布局算下一状态;收起后只在「放回去也不会把胶囊挤到下一行」时才展开(滞回,不来回闪)。 */
function nextState(node: HTMLElement, next: Element | null, prev: SeparatorState): SeparatorState {
  const parent = node.parentElement;
  const gap = parent ? columnGap(parent) : 0;
  const afterAction = sameLine(node.previousElementSibling, node);
  const beforePill = sameLine(node, next);
  if (!prev.collapsed) return { visible: afterAction && beforePill, collapsed: !afterAction, gap };
  const expand = afterAction && beforePill && !!next && !!parent && fitsExpanded(next, parent, gap);
  return { visible: expand, collapsed: !expand, gap };
}

function sameState(a: SeparatorState, b: SeparatorState): boolean {
  return a.visible === b.visible && a.collapsed === b.collapsed && a.gap === b.gap;
}

export interface SavedFilterSeparatorProps {
  /** 分隔线之后的内容组(`display: contents`),取它的第一个子元素判同行。 */
  nextRef: RefObject<HTMLElement | null>;
  testId?: string;
}

/**
 * 行内放置时宿主动作与胶囊之间的竖线:与前一个动作、后一枚胶囊都在同一行才可见。
 * - 落在行尾:只切 `invisible`(仍占位),换行宽度附近不会因卸载重排而来回闪。
 * - 折到行首:切 `invisible` 并以负外边距收起(不占位),新行左缘与上一行对齐;
 *   收起后只有放回去也不会挤走胶囊时才展开,避免在临界宽度来回切换。
 * 尺寸只经 `useElementSize` 跟踪所在行,每次提交后在 layout 阶段重判。
 */
export function SavedFilterSeparator({ nextRef, testId }: SavedFilterSeparatorProps) {
  const [node, setNode] = useState<HTMLSpanElement | null>(null);
  const [state, setState] = useState<SeparatorState>({ visible: false, collapsed: false, gap: 0 });
  // 行宽 / 行高变化触发重渲染,下面的 layout effect 随之重判。
  useElementSize(node?.parentElement ?? null);
  useLayoutEffect(() => {
    if (!node) return;
    const next = nextRef.current?.firstElementChild ?? null;
    setState((prev) => {
      const computed = nextState(node, next, prev);
      return sameState(prev, computed) ? prev : computed;
    });
  });
  const style: CSSProperties | undefined = state.collapsed ? { marginInlineEnd: -(1 + state.gap) } : undefined;
  return (
    <span
      ref={setNode}
      aria-hidden="true"
      className={`h-4 w-px shrink-0 self-center bg-hairline ${state.visible ? "" : "invisible"}`.trim()}
      style={style}
      data-part="saved-filter-separator"
      data-collapsed={state.collapsed ? "" : undefined}
      data-test-id={testId ? `${testId}-separator` : undefined}
    />
  );
}

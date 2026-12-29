"use client";

/** 紧凑版式(触屏、窄屏)里替代拖柄的上移 / 下移两个按钮;组内首尾各禁用一个方向。 */

import { useLayoutEffect, useRef, useState, type MouseEvent } from "react";

import { Icon } from "../icons/icon";
import { buttonClasses } from "../primitives/button-classes";
import { useSortController } from "./sortable-controller";
import { sortPartId, sortReasonProps } from "./sortable-handle";
import { focusedElement } from "./sortable-model";

const MOVE_BUTTON_CLASS = `${buttonClasses({ variant: "ghost", size: "sm", iconOnly: true })} aria-disabled:opacity-40 aria-disabled:cursor-not-allowed`;

/**
 * 焦点所在的按钮即将被禁用(下移到末位 / 上移到首位):先把焦点交给另一个方向,
 * 否则浏览器会把焦点从禁用按钮上丢到 body。
 */
function keepFocusInside(element: HTMLElement, next: { up: boolean; down: boolean }): void {
  const active = focusedElement();
  if (!active || !element.contains(active)) return;
  const direction = active.getAttribute("data-direction");
  const other = direction === "down" ? "up" : "down";
  if (direction === null || next[direction === "down" ? "down" : "up"] || !next[other]) return;
  element.querySelector<HTMLElement>(`[data-direction='${other}']`)?.focus();
}

/** 上移 / 下移;不在可排序组内时不渲染。 */
export function SortMoveButtons({ rowKey }: { rowKey: string }) {
  const controller = useSortController();
  const ref = useRef<HTMLSpanElement>(null);
  const [edges, setEdges] = useState({ up: true, down: true });
  // 每次渲染后按同组行重算首尾(行增删、换序后控制器 / 单元格都会重渲染);值没变不写状态。
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || !controller) return;
    const next = controller.edges(element, rowKey);
    keepFocusInside(element, next);
    setEdges((prev) => (prev.up === next.up && prev.down === next.down ? prev : next));
  });
  if (!controller) return null;
  const { labels, disabled, disabledReason } = controller;
  // 整体停用 → aria-disabled(仍可聚焦、读出原因);只是组内首尾 → 原生 disabled 那一个方向。
  const reason = sortReasonProps(controller);
  const step = (event: MouseEvent<HTMLButtonElement>, delta: -1 | 1) => controller.step(event.currentTarget, rowKey, delta);
  return (
    <span ref={ref} className="inline-flex items-center gap-1" data-part="sort-move">
      <button
        type="button"
        className={MOVE_BUTTON_CLASS}
        disabled={!disabled && !edges.up}
        aria-label={labels.moveUp}
        {...reason}
        title={disabledReason ?? labels.moveUp}
        data-test-id={sortPartId(controller, `sort-up-${rowKey}`)}
        data-direction="up"
        onClick={(event) => step(event, -1)}
      >
        <Icon glyph="chevronUp" size={14} />
      </button>
      <button
        type="button"
        className={MOVE_BUTTON_CLASS}
        disabled={!disabled && !edges.down}
        aria-label={labels.moveDown}
        {...reason}
        title={disabledReason ?? labels.moveDown}
        data-test-id={sortPartId(controller, `sort-down-${rowKey}`)}
        data-direction="down"
        onClick={(event) => step(event, 1)}
      >
        <Icon glyph="chevronDown" size={14} />
      </button>
    </span>
  );
}

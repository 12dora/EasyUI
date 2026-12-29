"use client";

import { useLayoutEffect, useMemo, useRef, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";

import { useEscapeCapture } from "../primitives/escape-capture";
import type { Point2D } from "./geometry";
import type { ChartInputSource, ChartTooltipApi, ChartTooltipContent } from "./tooltip";

/**
 * 一张图的交互模型:第 i 项的提示内容(null = 不可高亮,键盘跳过)与提示框锚点(SVG 坐标,= 标记中心)。
 * 指针、触屏、键盘三条路径都走它,内容只有一处来源。
 */
export interface ChartInteractionModel {
  count: number;
  contentOf: (index: number) => ChartTooltipContent | null;
  anchorOf: (index: number) => Point2D | null;
}

type PointerHandler = (event: ReactPointerEvent<SVGElement>) => void;

/** 挂在每个标记(热区 / 扇区 / 图例行)上的一组稳定处理器;下标读自 `data-mark-index`。 */
export interface ChartMarkHandlers {
  onPointerEnter: PointerHandler;
  onPointerMove: PointerHandler;
  onPointerDown: PointerHandler;
  onPointerLeave: PointerHandler;
}

export function isTouchPointer(event: { pointerType?: string }): boolean {
  return event.pointerType === "touch";
}

export function pointerSource(event: { pointerType?: string }): ChartInputSource {
  return isTouchPointer(event) ? "touch" : "pointer";
}

/** 渲染后同步到 ref 的最新值:处理器保持稳定,读到的模型总是最新。 */
function useLatest<T>(value: T): { readonly current: T } {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}

function markIndex(element: Element): number | null {
  const raw = element.getAttribute("data-mark-index");
  const index = raw === null ? Number.NaN : Number(raw);
  return Number.isInteger(index) ? index : null;
}

/**
 * 标记的指针处理器:进入 / 移动 / 按下都显示(触屏点按靠 `pointerdown`);
 * 鼠标离开收起,触屏离开不收起(点图外由 `useChartTooltip` 收起)。
 */
export function useMarkHandlers(tip: ChartTooltipApi, model: ChartInteractionModel): ChartMarkHandlers {
  const latest = useLatest(model);
  const { show, hide } = tip;
  return useMemo(() => {
    const activate: PointerHandler = (event) => {
      const index = markIndex(event.currentTarget);
      const content = index === null ? null : latest.current.contentOf(index);
      if (index !== null && content) show(event, content, index, pointerSource(event));
    };
    const leave: PointerHandler = (event) => {
      if (!isTouchPointer(event)) hide();
    };
    return { onPointerEnter: activate, onPointerMove: activate, onPointerDown: activate, onPointerLeave: leave };
  }, [latest, show, hide]);
}

/** 从 `from` 起沿 `step` 方向找第一个可高亮的下标。 */
function seek(model: ChartInteractionModel, from: number, step: 1 | -1): number | null {
  for (let index = from; index >= 0 && index < model.count; index += step) {
    if (model.contentOf(index)) return index;
  }
  return null;
}

const STEP: Partial<Record<string, 1 | -1>> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** ←/↑ 上一项、→/↓ 下一项、Home / End 首尾;不循环。没有高亮时 → 从第一项开始、← 从最后一项开始。 */
export function nextChartIndex(key: string, current: number | null, model: ChartInteractionModel): number | null {
  const last = model.count - 1;
  if (key === "Home") return seek(model, 0, 1);
  if (key === "End") return seek(model, last, -1);
  const step = STEP[key];
  if (step === undefined) return null;
  if (current === null) return seek(model, step === 1 ? 0 : last, step);
  return seek(model, current + step, step) ?? current;
}

export interface ChartKeyboardHandlers {
  onKeyDown: (event: KeyboardEvent<SVGSVGElement>) => void;
  onBlur: () => void;
}

/**
 * 键盘浏览:方向键移动高亮,提示框放在标记中心(先把标记滚进可视区),失焦收起。
 * 提示框开着(指针或键盘)时在全库 Esc 层栈里:第一次 Esc 只收提示框,所在的 Dialog / SlideOver 等下一次。
 */
export function useChartKeyboard(tip: ChartTooltipApi, model: ChartInteractionModel): ChartKeyboardHandlers {
  const latest = useLatest({ model, activeIndex: tip.activeIndex, source: tip.source });
  const { show, hide } = tip;
  useEscapeCapture(tip.activeIndex !== null, hide);
  return useMemo(() => {
    const onKeyDown = (event: KeyboardEvent<SVGSVGElement>): void => {
      const { model: current, activeIndex } = latest.current;
      const next = nextChartIndex(event.key, activeIndex, current);
      const content = next === null ? null : current.contentOf(next);
      const anchor = next === null ? null : current.anchorOf(next);
      if (next === null || !content || !anchor) return;
      event.preventDefault();
      event.currentTarget.querySelector(`[data-mark-index="${next}"]`)?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      const rect = event.currentTarget.getBoundingClientRect();
      show({ clientX: rect.left + anchor.x, clientY: rect.top + anchor.y }, content, next, "keyboard");
    };
    const onBlur = (): void => {
      if (latest.current.source === "keyboard") hide();
    };
    return { onKeyDown, onBlur };
  }, [latest, show, hide]);
}

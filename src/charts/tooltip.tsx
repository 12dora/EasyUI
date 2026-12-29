"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from "react";

import { TOOLTIP_CLASS } from "../primitives/popover-timing";
import { useElementSize } from "../primitives/use-element-size";
import { TOOLTIP_ESTIMATE, clampTooltipPosition, type Point2D } from "./geometry";
import type { ChartTooltipRow, ChartTooltipState } from "./types";

/** 光标坐标(取自 PointerEvent / MouseEvent)。 */
export interface ChartPointer {
  clientX: number;
  clientY: number;
}

export type ChartTooltipContent = Omit<ChartTooltipState, "x" | "y">;

/** 谁打开的提示框:鼠标 / 笔(`pointer`)、触屏(`touch`,离开不收起,点图外收起)、键盘(`keyboard`,同时播报)。 */
export type ChartInputSource = "pointer" | "touch" | "keyboard";

/**
 * 提示框坐标(相对图容器)的外部仓库:同一项上移动光标只改这里,只有提示框自己重渲染,
 * 图的标记层不跟着每帧重画。
 */
export interface ChartTooltipPosition {
  get: () => Point2D | null;
  set: (point: Point2D | null) => void;
  subscribe: (listener: () => void) => () => void;
}

/** 新建一个提示框坐标仓库(`useChartTooltip` 内部用;自绘提示框的宿主 / 测试也可直接用)。 */
export function createChartTooltipPosition(): ChartTooltipPosition {
  let current: Point2D | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set: (point) => {
      if (point === current || (point && current && point.x === current.x && point.y === current.y)) return;
      current = point;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

interface ActiveState {
  key: string;
  index: number | null;
  content: ChartTooltipContent | null;
  source: ChartInputSource | null;
}

export interface ChartTooltipApi {
  /** 当前提示内容;null = 不显示。 */
  content: ChartTooltipContent | null;
  /** 当前高亮的数据下标;其余标记调暗。 */
  activeIndex: number | null;
  source: ChartInputSource | null;
  position: ChartTooltipPosition;
  /** 高亮 `index` 并把提示框放到 `pointer`;下标与内容都没变时只移动提示框。 */
  show: (pointer: ChartPointer, content: ChartTooltipContent, index: number, source?: ChartInputSource) => void;
  hide: () => void;
  /** 挂在图容器上:提示框坐标相对它计算,点在它外面收起提示框。 */
  bindContainer: (node: HTMLDivElement | null) => void;
  container: RefObject<HTMLDivElement | null>;
}

function contentKeyOf(content: ChartTooltipContent | null): string | null {
  if (!content) return null;
  return [content.label, content.series ?? "", content.valueText, content.unitLabel ?? "", content.detailText ?? ""].join("\u0000");
}

const IDLE = { index: null, content: null, source: null } as const;

function sameActive(a: ActiveState, b: ActiveState): boolean {
  return a.key === b.key && a.index === b.index && a.source === b.source && contentKeyOf(a.content) === contentKeyOf(b.content);
}

/** 有提示框时,在图容器外按下指针(触屏点图外)就收起。 */
function useDismissOutside(open: boolean, container: RefObject<HTMLDivElement | null>, hide: () => void): void {
  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: PointerEvent): void => {
      const node = container.current;
      if (node && event.target instanceof Node && node.contains(event.target)) return;
      hide();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open, container, hide]);
}

/**
 * 四种图共用的悬停态。高亮下标 + 内容是 React 状态,只在下标 / 内容 / 来源变化时更新;
 * 提示框坐标在 `position` 仓库里,光标在同一项上移动不会重渲染整张图。
 * `transitionKey`(指标 + 数据代次)变了就清空,A→B→A 也在渲染阶段写回清空,不会「复活」A 的旧提示。
 */
export function useChartTooltip(transitionKey: string): ChartTooltipApi {
  const [active, setActive] = useState<ActiveState>({ key: transitionKey, ...IDLE });
  if (active.key !== transitionKey && active.index !== null) setActive({ key: transitionKey, ...IDLE });
  const current = active.key === transitionKey && active.index !== null;
  const [position] = useState(createChartTooltipPosition);
  const container = useRef<HTMLDivElement | null>(null);
  const bindContainer = useCallback((node: HTMLDivElement | null) => {
    container.current = node;
  }, []);
  const committed = useRef(active);
  useLayoutEffect(() => {
    committed.current = active;
  });
  const show = useCallback(
    (pointer: ChartPointer, content: ChartTooltipContent, index: number, source: ChartInputSource = "pointer") => {
      const rect = container.current?.getBoundingClientRect();
      if (!rect) return;
      position.set({ x: pointer.clientX - rect.left, y: pointer.clientY - rect.top });
      const next: ActiveState = { key: transitionKey, index, content, source };
      // 下标 / 内容 / 来源都没变:只动坐标仓库,不发 setState(函数式 setState 返回旧值仍可能多渲染一次)。
      if (sameActive(committed.current, next)) return;
      committed.current = next;
      setActive(next);
    },
    [position, transitionKey],
  );
  const hide = useCallback(() => {
    position.set(null);
    if (committed.current.index === null) return;
    committed.current = { key: transitionKey, ...IDLE };
    setActive(committed.current);
  }, [position, transitionKey]);
  useDismissOutside(current, container, hide);
  return useMemo(
    () => ({
      content: current ? active.content : null,
      activeIndex: current ? active.index : null,
      source: current ? active.source : null,
      position,
      show,
      hide,
      bindContainer,
      container,
    }),
    [active, current, position, show, hide, bindContainer],
  );
}

export interface ChartTooltipProps {
  content: ChartTooltipContent | null;
  /** 坐标仓库(`useChartTooltip().position` 或 `createChartTooltipPosition()`)。 */
  position: ChartTooltipPosition;
  containerWidth: number;
  containerHeight: number;
  /** 提示框的 data-test-id。 */
  testId?: string;
}

function withUnit(valueText: string, unitLabel: string | undefined): string {
  return unitLabel ? `${valueText} ${unitLabel}` : valueText;
}

/** 多序列的一行:线段色块 + 序列名(弱化)+ 数值(右对齐)。 */
function TooltipRow({ row, unitLabel }: { row: ChartTooltipRow; unitLabel?: string }) {
  return (
    <div className="mt-0.5 flex items-center gap-1.5 tabular-nums text-ink" data-part="chart-tooltip-row" data-series={row.series}>
      {row.color ? <span aria-hidden="true" className="inline-block h-0.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: row.color }} /> : null}
      <span className="text-ink-faint">{row.series}</span>
      <span className="ml-auto pl-3">{withUnit(row.valueText, unitLabel)}</span>
    </div>
  );
}

/** 与说明浮层同一套外观(`TOOLTIP_CLASS`);不经 PopoverSurface,阴影自己补;不接指针事件。 */
const CHART_TOOLTIP_CLASS = `pointer-events-none absolute z-10 shadow-raised ${TOOLTIP_CLASS}`;

/**
 * 统一的图表提示框:HTML 浮层(不是 SVG `<title>`),`pointer-events: none`,外观与说明浮层一致。
 * 按实测尺寸(useElementSize,未布局完时用估算)夹在图容器内,靠右 / 靠下时翻到光标另一侧。
 * 坐标从 `position` 仓库订阅,移动时只有它重渲染。
 */
export function ChartTooltip({ content, position, containerWidth, containerHeight, testId }: ChartTooltipProps) {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const size = useElementSize(node, { box: "border", fallback: TOOLTIP_ESTIMATE });
  const point = useSyncExternalStore(position.subscribe, position.get, position.get);
  if (!content || !point) return null;
  const { left, top } = clampTooltipPosition(point, { width: containerWidth, height: containerHeight }, size);
  return (
    <div
      ref={setNode}
      role="tooltip"
      data-part="chart-tooltip"
      data-test-id={testId}
      className={CHART_TOOLTIP_CLASS}
      style={{ left, top }}
    >
      <div className="break-words font-medium text-ink">{content.label}</div>
      {content.series ? <div className="mt-0.5 text-ink-faint">{content.series}</div> : null}
      {content.rows && content.rows.length > 0 ? (
        content.rows.map((row, index) => <TooltipRow key={`${index}-${row.series}`} row={row} unitLabel={content.unitLabel} />)
      ) : (
        <div className="mt-0.5 tabular-nums text-ink" data-part="chart-tooltip-value">
          {withUnit(content.valueText, content.unitLabel)}
        </div>
      )}
      {content.detailText ? <div className="mt-0.5 tabular-nums text-ink-faint">{content.detailText}</div> : null}
    </div>
  );
}

/** 读屏播报用的一行文字:标签 · 系列 · 数值 单位 · 占比;多序列时逐个报「序列 数值 单位」。 */
export function tooltipAnnouncement(content: ChartTooltipContent | null): string {
  if (!content) return "";
  const values = content.rows && content.rows.length > 0 ? content.rows.map((row) => `${row.series} ${withUnit(row.valueText, content.unitLabel)}`) : [withUnit(content.valueText, content.unitLabel)];
  return [content.label, content.series, ...values, content.detailText].filter(Boolean).join(" ");
}

export interface ChartUnitCaptionProps {
  unitLabel?: string;
  /** 标注的 data-test-id。 */
  testId?: string;
}

/** 图右上角的单位 / 指标短标注;放在淡入淡出层之外,不随换指标闪烁。 */
export function ChartUnitCaption({ unitLabel, testId }: ChartUnitCaptionProps) {
  if (!unitLabel) return null;
  return (
    <div className="pointer-events-none absolute right-0 top-0 text-caption leading-none text-ink-faint" data-part="chart-unit" data-test-id={testId}>
      {unitLabel}
    </div>
  );
}

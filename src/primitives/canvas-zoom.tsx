"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type JSX, type MutableRefObject, type ReactNode } from "react";
import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { CANVAS_ZOOM_LABEL_CATALOG, type CanvasZoomLabels } from "./canvas-zoom-labels";
import {
  anchoredScroll,
  CANVAS_ZOOM_DEFAULT,
  CANVAS_ZOOM_MAX,
  CANVAS_ZOOM_MIN,
  canvasZoomSteps,
  canZoomStep,
  centeredScrollLeft,
  clampScale,
  computeFitScale,
  computeInitialWidthScale,
  computeRevealScroll,
  wheelZoomScale,
  type ZoomBounds,
  type ZoomRect,
  type ZoomSize,
} from "./canvas-zoom-math";
import { readElementSize } from "./element-width-core";
import { useElementSize } from "./use-element-size";
import { ZoomControls } from "./zoom-controls";
import { nextZoomStep, type ZoomDirection } from "./zoom-steps";

export { CANVAS_ZOOM_LABEL_CATALOG, type CanvasZoomLabels };

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
const SCALE_EPSILON = 1e-6;
const SIZE_EPSILON = 1;

type RevealTarget = Element | (() => Element | null);

type PendingIntent =
  | { readonly kind: "initial" | "fit" | "center" }
  | {
      readonly kind: "anchor";
      readonly fromScale: number;
      readonly fromViewportWidth: number;
      readonly anchorX: number;
      readonly anchorY: number;
      readonly scrollLeft: number;
      readonly scrollTop: number;
    };

interface ZoomQueue {
  seenViewport: HTMLDivElement | null;
  intent: PendingIntent | null;
  reveal: RevealTarget | null;
  scale: number;
  bump: (() => void) | null;
}

/** `useCanvasZoom` 与 `CanvasZoomViewport` 之间的内部接线;宿主不直接使用。 */
export interface CanvasZoomInternal {
  readonly viewportRef: MutableRefObject<HTMLDivElement | null>;
  readonly contentRef: MutableRefObject<HTMLDivElement | null>;
  readonly queueRef: MutableRefObject<ZoomQueue>;
  readonly bounds: ZoomBounds;
  readonly initialFitWidthMin: number | undefined;
  readonly applyScale: (nextScale: number) => void;
  readonly zoomAt: (nextScale: number, anchorX: number, anchorY: number) => void;
}

const isMeasurableSize = (size: ZoomSize): boolean => size.width > 0 && size.height > 0;

function computedBottomPadding(element: Element): number {
  return typeof getComputedStyle === "function" ? Math.max(0, Number.parseFloat(getComputedStyle(element).paddingBottom) || 0) : 0;
}

/** 可用视口高度 = `clientHeight` 扣除计算后的底部内边距(宿主经 `className` 如 `pb-16` 为浮条留白)。 */
const usableViewportHeight = (viewport: HTMLElement): number => Math.max(0, viewport.clientHeight - computedBottomPadding(viewport));

function viewportRevealRect(viewport: HTMLElement): ZoomRect {
  const rect = viewport.getBoundingClientRect();
  const usableHeight = usableViewportHeight(viewport);
  const bottom =
    usableHeight > 0 || viewport.clientHeight > 0
      ? rect.top + viewport.clientTop + usableHeight
      : Math.max(rect.top, rect.bottom - computedBottomPadding(viewport));
  const right = viewport.clientWidth > 0 ? rect.left + viewport.clientLeft + viewport.clientWidth : rect.right;
  return { left: rect.left + viewport.clientLeft, right, top: rect.top + viewport.clientTop, bottom };
}

function scrollToReveal(viewport: HTMLElement, target: Element): void {
  const next = computeRevealScroll(viewportRevealRect(viewport), target.getBoundingClientRect(), {
    left: viewport.scrollLeft,
    top: viewport.scrollTop,
  });
  if (next.left !== viewport.scrollLeft) viewport.scrollLeft = next.left;
  if (next.top !== viewport.scrollTop) viewport.scrollTop = next.top;
}

/** 已提交的自然尺寸是否与内容当前布局尺寸一致(未提交的展开/收缩先等 sizer 落定再显露)。 */
function isContentCommitted(content: HTMLElement | null, committed: ZoomSize): boolean {
  if (!content || !isMeasurableSize(committed)) return false;
  const present = readElementSize(content, "border");
  return isMeasurableSize(present) && Math.abs(committed.width - present.width) < SIZE_EPSILON && Math.abs(committed.height - present.height) < SIZE_EPSILON;
}

/** 从已提交的 sizer 反推自然尺寸,供即时显露判断 sizer 是否与内容布局同步。 */
function isSizesCommitted(viewport: HTMLDivElement | null, content: HTMLDivElement | null, scale: number): boolean {
  const sizer = content?.parentElement;
  if (!viewport || !sizer || scale <= 0 || !isMeasurableSize(readElementSize(viewport, "border"))) return false;
  return isContentCommitted(content, { width: Number.parseFloat(sizer.style.width) / scale, height: Number.parseFloat(sizer.style.height) / scale });
}

function resolveRevealTarget(target: RevealTarget): Element | null {
  const element = typeof target === "function" ? target() : target;
  return element && element.isConnected ? element : null;
}

function intentScale(kind: "initial" | "fit", viewport: HTMLElement, naturalSize: ZoomSize, internal: CanvasZoomInternal): number | null {
  if (kind === "fit") {
    return computeFitScale({ width: viewport.clientWidth, height: usableViewportHeight(viewport) }, naturalSize, internal.bounds);
  }
  return internal.initialFitWidthMin === undefined
    ? null
    : computeInitialWidthScale(viewport.clientWidth, naturalSize.width, internal.initialFitWidthMin, internal.bounds);
}

/** 落定挂起意图;若需先切换比例则返回 `true`,留待下一 layout 拍居中后再显露。 */
function resolvePendingIntent(viewport: HTMLElement, internal: CanvasZoomInternal, naturalSize: ZoomSize, scale: number): boolean {
  const queue = internal.queueRef.current;
  const intent = queue.intent;
  if (!intent) return false;
  if (intent.kind === "initial" || intent.kind === "fit") {
    const nextScale = intentScale(intent.kind, viewport, naturalSize, internal);
    if (nextScale !== null && Math.abs(nextScale - scale) >= SCALE_EPSILON) {
      queue.intent = { kind: "center" };
      internal.applyScale(nextScale);
      return true;
    }
  }
  queue.intent = null;
  if (intent.kind === "anchor") {
    const next = anchoredScroll({
      ...intent,
      toScale: scale,
      contentWidth: naturalSize.width,
      contentHeight: naturalSize.height,
      viewportWidth: viewport.clientWidth,
      viewportHeight: usableViewportHeight(viewport),
    });
    viewport.scrollLeft = next.left;
    viewport.scrollTop = next.top;
    return false;
  }
  viewport.scrollLeft = centeredScrollLeft(naturalSize.width, scale, viewport.clientWidth);
  viewport.scrollTop = 0;
  return false;
}

function resolvePendingReveal(viewport: HTMLElement, internal: CanvasZoomInternal, naturalSize: ZoomSize): void {
  const queue = internal.queueRef.current;
  const target = queue.reveal;
  if (!target || !isContentCommitted(internal.contentRef.current, naturalSize)) return;
  queue.reveal = null;
  const element = resolveRevealTarget(target);
  if (element) scrollToReveal(viewport, element);
}

function nextAnchorIntent(prev: PendingIntent | null, viewport: HTMLDivElement, scale: number, anchorX: number, anchorY: number): PendingIntent {
  if (prev?.kind === "anchor") return { ...prev, anchorX, anchorY };
  if (prev?.kind === "initial" || !isMeasurableSize(readElementSize(viewport, "border"))) return { kind: "center" };
  return { kind: "anchor", fromScale: scale, fromViewportWidth: viewport.clientWidth, anchorX, anchorY, scrollLeft: viewport.scrollLeft, scrollTop: viewport.scrollTop };
}

export interface CanvasZoomOptions {
  /** 最小缩放比例,缺省 0.25(25%)。 */
  min?: number;
  /** 最大缩放比例,缺省 2(200%)。 */
  max?: number;
  /** 初始缩放比例,缺省 1(100%)。 */
  defaultScale?: number;
  /** 首次显示按内容宽度适配且不低于该比例(如 0.67),随后水平居中、顶对齐;缺省保持 `defaultScale`。 */
  initialFitWidthMin?: number;
}

export interface CanvasZoom {
  readonly scale: number;
  readonly canZoomIn: boolean;
  readonly canZoomOut: boolean;
  zoom(direction: ZoomDirection): void;
  fit(): void;
  reveal(target: RevealTarget): void;
  /** `CanvasZoomViewport` 内部接线;宿主不要使用。 */
  readonly internal: CanvasZoomInternal;
}

/**
 * 可滚动画布的缩放状态:档位步进、一次性适配画布、锚点保持与最小滚动显露。
 * 回调引用按 `[min, max]` 稳定;返回对象仅在 `scale` 或端点可用态变化时更新。
 */
export function useCanvasZoom(options?: CanvasZoomOptions): CanvasZoom {
  const min = Math.max(0.01, options?.min ?? CANVAS_ZOOM_MIN);
  const max = Math.max(min, options?.max ?? CANVAS_ZOOM_MAX);
  const initialFitWidthMin = options?.initialFitWidthMin;
  const [scale, setScale] = useState(() => clampScale(options?.defaultScale ?? CANVAS_ZOOM_DEFAULT, min, max));

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const queueRef = useRef<ZoomQueue>({ seenViewport: null, intent: null, reveal: null, scale, bump: null });

  const bounds = useMemo<ZoomBounds>(() => ({ min, max }), [min, max]);
  const steps = useMemo(() => canvasZoomSteps(min, max), [min, max]);

  const applyScale = useCallback((nextScale: number) => {
    queueRef.current.scale = nextScale;
    setScale(nextScale);
  }, []);

  const zoomAt = useCallback(
    (nextScale: number, anchorX: number, anchorY: number) => {
      const queue = queueRef.current;
      const next = clampScale(nextScale, bounds.min, bounds.max);
      if (Math.abs(next - queue.scale) < SCALE_EPSILON) return;
      const viewport = viewportRef.current;
      if (viewport) queue.intent = nextAnchorIntent(queue.intent, viewport, queue.scale, anchorX, anchorY);
      applyScale(next);
      queue.bump?.();
    },
    [applyScale, bounds],
  );

  const zoom = useCallback(
    (direction: ZoomDirection) => {
      const next = nextZoomStep(queueRef.current.scale * 100, direction, steps) / 100;
      const viewport = viewportRef.current;
      zoomAt(next, viewport ? viewport.clientWidth / 2 : 0, viewport ? usableViewportHeight(viewport) / 2 : 0);
    },
    [steps, zoomAt],
  );

  const fit = useCallback(() => {
    queueRef.current.intent = { kind: "fit" };
    queueRef.current.bump?.();
  }, []);

  const reveal = useCallback((target: RevealTarget) => {
    const queue = queueRef.current;
    if (typeof target !== "function" && !target.isConnected) {
      queue.reveal = null;
      return;
    }
    const viewport = viewportRef.current;
    if (viewport && queue.seenViewport === viewport && queue.intent === null && isSizesCommitted(viewport, contentRef.current, queue.scale)) {
      queue.reveal = null;
      const element = resolveRevealTarget(target);
      if (element) scrollToReveal(viewport, element);
      return;
    }
    queue.reveal = target;
    queue.bump?.();
  }, []);

  const internal = useMemo<CanvasZoomInternal>(
    () => ({ viewportRef, contentRef, queueRef, bounds, initialFitWidthMin, applyScale, zoomAt }),
    [bounds, initialFitWidthMin, applyScale, zoomAt],
  );

  const canZoomIn = canZoomStep(scale, "in", bounds);
  const canZoomOut = canZoomStep(scale, "out", bounds);

  return useMemo<CanvasZoom>(() => ({ scale, canZoomIn, canZoomOut, zoom, fit, reveal, internal }), [scale, canZoomIn, canZoomOut, zoom, fit, reveal, internal]);
}

export interface CanvasZoomViewportProps {
  zoom: CanvasZoom;
  children: ReactNode;
  /** 附加样式;宿主可通过底部内边距(如 `pb-16`)为底部浮动工具栏留出安全区,适配、锚点钳制与显露均扣除该留白。 */
  className?: string;
  testId?: string;
}

/** 缩放视口:滚动容器 + 按自然尺寸 × 比例撑开的 sizer + `transform: scale()` 缩放层。 */
export function CanvasZoomViewport({ zoom, children, className = "", testId }: CanvasZoomViewportProps): JSX.Element {
  const { internal, scale } = zoom;
  const [tick, setTick] = useState(0);
  const bump = useCallback(() => setTick((count) => count + 1), []);
  const naturalSize = useElementSize(internal.contentRef, { box: "border" });
  const viewportMeasurable = useElementSize(internal.viewportRef, { box: "border", select: isMeasurableSize }) ?? false;

  useIsomorphicLayoutEffect(() => {
    const queue = internal.queueRef.current;
    queue.bump = bump;
    return () => {
      if (queue.bump === bump) queue.bump = null;
    };
  }, [internal, bump]);

  // 唯一落定滚动位置的 layout effect:每个新视口元素挂起 initial;尺寸就绪后先落定意图(需改比例时先改比例、下拍再居中),再显露。
  useIsomorphicLayoutEffect(() => {
    const viewport = internal.viewportRef.current;
    if (!viewport) return;
    const queue = internal.queueRef.current;
    if (queue.seenViewport !== viewport) {
      queue.seenViewport = viewport;
      if (queue.intent?.kind !== "fit") queue.intent = { kind: "initial" };
    }
    // 面板刚被隐藏时观察值还是旧的,按实际尺寸再核对一次,避免意图按 0 宽算掉。
    if (!viewportMeasurable || !isMeasurableSize(readElementSize(viewport, "border"))) return;
    if (!isMeasurableSize(naturalSize) || Math.abs(scale - queue.scale) >= SCALE_EPSILON) return;
    if (resolvePendingIntent(viewport, internal, naturalSize, scale)) return;
    resolvePendingReveal(viewport, internal, naturalSize);
  }, [internal, naturalSize, scale, viewportMeasurable, tick]);

  // Ctrl/⌘ + 滚轮连续缩放并阻止浏览器页面缩放;普通滚轮原样滚动。
  useEffect(() => {
    const viewport = internal.viewportRef.current;
    if (!viewport) return undefined;
    const onWheel = (event: WheelEvent): void => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const rect = viewport.getBoundingClientRect();
      const next = wheelZoomScale(internal.queueRef.current.scale, event.deltaY, event.deltaMode, internal.bounds);
      internal.zoomAt(next, event.clientX - rect.left, event.clientY - rect.top);
    };
    viewport.addEventListener("wheel", onWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", onWheel);
  }, [internal]);

  const hasSize = isMeasurableSize(naturalSize);
  const sizerStyle = hasSize ? { width: naturalSize.width * scale, height: naturalSize.height * scale } : undefined;

  return (
    <div
      ref={internal.viewportRef}
      data-part="canvas-zoom-viewport"
      data-test-id={testId}
      className={`h-full w-full min-h-0 min-w-0 overflow-auto ${className}`.trim()}
    >
      <div className={hasSize ? "relative mx-auto overflow-hidden" : "relative mx-auto w-max"} style={sizerStyle}>
        {/* 未缩放外层承载自然尺寸量测,避免首帧量到缩放后的盒子。 */}
        <div ref={internal.contentRef} data-part="canvas-zoom-content" className="w-max">
          <div className="w-max" style={{ transform: `scale(${scale})`, transformOrigin: "0 0" }}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

export interface CanvasZoomBarProps {
  zoom: CanvasZoom;
  labels?: Partial<CanvasZoomLabels>;
  locale?: UiLocale;
  className?: string;
  testId?: string;
}

/** 画布缩放工具栏:带边框的浮层表面,由宿主通过 `className` 定位。 */
export function CanvasZoomBar({ zoom, labels: labelOverrides, locale, className = "", testId }: CanvasZoomBarProps): JSX.Element {
  const labels = useDefaultLabels(CANVAS_ZOOM_LABEL_CATALOG, labelOverrides, locale);
  return (
    <div
      role="toolbar"
      aria-label={labels.toolbar}
      data-part="canvas-zoom-bar"
      data-test-id={testId}
      className={`inline-flex items-center rounded-md border border-hairline bg-paper p-1 shadow-raised ${className}`.trim()}
    >
      <ZoomControls
        percent={zoom.scale * 100}
        canZoomIn={zoom.canZoomIn}
        canZoomOut={zoom.canZoomOut}
        onZoom={zoom.zoom}
        onFit={zoom.fit}
        labels={labels}
        testId={testId}
      />
    </div>
  );
}

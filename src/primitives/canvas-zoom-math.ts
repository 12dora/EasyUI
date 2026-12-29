/**
 * 画布缩放的纯几何计算:档位裁剪、适配比例、锚点保持、居中偏移、最小滚动显露与滚轮比例。
 * 全部无 DOM 依赖,供 `canvas-zoom.tsx` 与单测共用。
 */
import { ZOOM_STEP_TOLERANCE, type ZoomDirection } from "./zoom-steps";

export const CANVAS_ZOOM_MIN = 0.25;
export const CANVAS_ZOOM_MAX = 2;
export const CANVAS_ZOOM_DEFAULT = 1;
export const CANVAS_ZOOM_REVEAL_MARGIN = 24;

/** 画布默认缩放档位(百分比)。 */
export const CANVAS_ZOOM_STEPS: readonly number[] = [25, 33, 50, 67, 75, 90, 100, 110, 125, 150, 175, 200];

const WHEEL_ZOOM_SENSITIVITY = 0.002;
const WHEEL_LINE_PX = 16;
const WHEEL_PAGE_PX = 400;

export interface ZoomSize {
  readonly width: number;
  readonly height: number;
}

export interface ZoomBounds {
  readonly min: number;
  readonly max: number;
}

export interface ZoomRect {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface ScrollPoint {
  readonly left: number;
  readonly top: number;
}

export interface AnchoredScrollInput {
  readonly fromScale: number;
  readonly toScale: number;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly scrollLeft: number;
  readonly scrollTop: number;
  readonly contentWidth: number;
  readonly contentHeight: number;
  /** 缩放前的视口宽度(滚动条出现/消失前后可能不同);缺省等同于 `viewportWidth`。 */
  readonly fromViewportWidth?: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
}

/** 将比例钳制到 `[min, max]`,非有限值回落到下限。 */
export function clampScale(scale: number, min: number, max: number): number {
  if (!Number.isFinite(scale)) return min;
  return Math.min(max, Math.max(min, scale));
}

/** 按 `[min, max]` 裁剪画布档位表(百分比),并补齐不在表内的端点。 */
export function canvasZoomSteps(min: number, max: number): readonly number[] {
  const minPercent = min * 100;
  const maxPercent = max * 100;
  const sliced = CANVAS_ZOOM_STEPS.filter((step) => step >= minPercent - ZOOM_STEP_TOLERANCE && step <= maxPercent + ZOOM_STEP_TOLERANCE);
  const steps = [...sliced];
  if (steps.length === 0 || steps[0]! > minPercent + ZOOM_STEP_TOLERANCE) steps.unshift(minPercent);
  if (steps[steps.length - 1]! < maxPercent - ZOOM_STEP_TOLERANCE) steps.push(maxPercent);
  return steps;
}

/** 当前比例是否还能沿指定方向继续步进。 */
export function canZoomStep(scale: number, direction: ZoomDirection, bounds: ZoomBounds): boolean {
  const percent = scale * 100;
  if (direction === "in") return percent < bounds.max * 100 - ZOOM_STEP_TOLERANCE;
  return percent > bounds.min * 100 + ZOOM_STEP_TOLERANCE;
}

/** 内容宽于视口时的水平居中 scrollLeft;更窄时返回 0(由 sizer 的 `mx-auto` 居中)。 */
export function centeredScrollLeft(contentWidth: number, scale: number, viewportWidth: number): number {
  return Math.max(0, (contentWidth * scale - viewportWidth) / 2);
}

/** 内容窄于视口时 sizer 左侧的居中留白。 */
function horizontalPad(contentWidth: number, scale: number, viewportWidth: number): number {
  return Math.max(0, (viewportWidth - contentWidth * scale) / 2);
}

/** 适配画布比例:完整显示内容,不高于 100%(且不超过 max),不低于 min。 */
export function computeFitScale(viewport: ZoomSize, content: ZoomSize, bounds: ZoomBounds): number {
  if (viewport.width <= 0 || viewport.height <= 0 || content.width <= 0 || content.height <= 0) {
    return clampScale(1, bounds.min, bounds.max);
  }
  const raw = Math.min(viewport.width / content.width, viewport.height / content.height);
  return clampScale(Math.min(1, raw), bounds.min, bounds.max);
}

/** 首次显示按宽度适配的比例:不高于 100%,不低于 `minScale`(结果钳制在 `[bounds.min, bounds.max]`)。 */
export function computeInitialWidthScale(
  viewportWidth: number,
  contentWidth: number,
  minScale: number,
  bounds: ZoomBounds,
): number {
  const floor = clampScale(minScale, bounds.min, bounds.max);
  if (viewportWidth <= 0 || contentWidth <= 0) return clampScale(1, floor, bounds.max);
  return clampScale(Math.min(1, viewportWidth / contentWidth), floor, bounds.max);
}

/**
 * 缩放时保持视口坐标 `(anchorX, anchorY)` 下的内容点不动,返回缩放后应设置的滚动位置。
 * 水平方向计入窄内容居中留白,结果钳制到合法滚动范围。
 */
export function anchoredScroll(input: AnchoredScrollInput): ScrollPoint {
  const {
    fromScale,
    toScale,
    anchorX,
    anchorY,
    scrollLeft,
    scrollTop,
    contentWidth,
    contentHeight,
    fromViewportWidth = input.viewportWidth,
    viewportWidth,
    viewportHeight,
  } = input;
  if (fromScale <= 0 || toScale <= 0) return { left: scrollLeft, top: scrollTop };
  const padBefore = horizontalPad(contentWidth, fromScale, fromViewportWidth);
  const padAfter = horizontalPad(contentWidth, toScale, viewportWidth);
  const contentX = (scrollLeft + anchorX - padBefore) / fromScale;
  const contentY = (scrollTop + anchorY) / fromScale;
  const maxLeft = Math.max(0, contentWidth * toScale - viewportWidth);
  const maxTop = Math.max(0, contentHeight * toScale - viewportHeight);
  const nextLeft = Math.min(maxLeft, Math.max(0, contentX * toScale - anchorX + padAfter));
  const nextTop = Math.min(maxTop, Math.max(0, contentY * toScale - anchorY));
  return { left: nextLeft, top: nextTop };
}

/** 单轴最小显露位移:目标已在安全区内或已覆盖安全区时不动,否则只滚到留出 `margin` 像素。 */
function revealAxisDelta(vStart: number, vEnd: number, tStart: number, tEnd: number, margin: number): number {
  const safeStart = vStart + margin;
  const safeEnd = vEnd - margin;
  if (tStart >= safeStart && tEnd <= safeEnd) return 0;
  if (tStart <= safeStart && tEnd >= safeEnd) return 0;
  if (tStart < safeStart) return tStart - safeStart;
  return Math.min(tEnd - safeEnd, tStart - safeStart);
}

/**
 * 根据视口与目标元素的 `getBoundingClientRect` 差值,计算让目标显露且留 `margin` 像素的最小滚动目标。
 * 任意缩放比例下都直接成立。
 */
export function computeRevealScroll(
  viewport: ZoomRect,
  target: ZoomRect,
  scroll: ScrollPoint,
  margin: number = CANVAS_ZOOM_REVEAL_MARGIN,
): ScrollPoint {
  const dx = revealAxisDelta(viewport.left, viewport.right, target.left, target.right, margin);
  const dy = revealAxisDelta(viewport.top, viewport.bottom, target.top, target.bottom, margin);
  return {
    left: Math.max(0, scroll.left + dx),
    top: Math.max(0, scroll.top + dy),
  };
}

/** 将滚轮 `deltaY` 换算为连续缩放后的比例并钳制到 `[min, max]`。 */
export function wheelZoomScale(currentScale: number, deltaY: number, deltaMode: number, bounds: ZoomBounds): number {
  const factor = deltaMode === 1 ? WHEEL_LINE_PX : deltaMode === 2 ? WHEEL_PAGE_PX : 1;
  const next = currentScale * Math.exp(-deltaY * factor * WHEEL_ZOOM_SENSITIVITY);
  return clampScale(next, bounds.min, bounds.max);
}

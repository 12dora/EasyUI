/**
 * 锚定浮层的纯定位计算(无 React、无 DOM,服务端也可 import)。
 *
 * 浮层走 portal + `position: fixed`,坐标一律是视口坐标:
 * - 纵向:首选一侧放不下、另一侧空间更大时翻转(flip);
 * - 横向:按对齐方式取初值,再夹进视口两侧安全边距内(shift),手机上贴边的触发点也不出屏。
 */

export type PopoverSide = "top" | "bottom";
export type PopoverAlign = "start" | "center" | "end";
export type PopoverPlacement = "bottom-start" | "bottom" | "bottom-end" | "top-start" | "top" | "top-end";

/** 锚点矩形(与 `getBoundingClientRect()` 同口径,视口坐标)。 */
export interface AnchorRect {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly width: number;
  readonly height: number;
}

export interface PanelSize {
  readonly width: number;
  readonly height: number;
}

export interface AnchoredPositionInput {
  readonly anchor: AnchorRect;
  /** 浮层内容的自然尺寸(高度用 scrollHeight,不受限高影响);首帧未测出时为 0,只按锚点放置。 */
  readonly panel: PanelSize;
  readonly viewport: PanelSize;
  readonly placement?: PopoverPlacement;
  /** 浮层与锚点的间距(px),默认 4。 */
  readonly offset?: number;
  /** 浮层与视口边缘的最小距离(px),默认 8。 */
  readonly padding?: number;
}

export interface AnchoredPosition {
  readonly top: number;
  readonly left: number;
  /** 翻转后的实际位置,写到 `data-placement` 供样式(如动效原点)使用。 */
  readonly placement: PopoverPlacement;
  /** 所在一侧可用的最大高度(已扣间距与安全边距);浮层超出时据此限高并内部滚动。 */
  readonly maxHeight: number;
  /** 锚点已完全滚出视口:浮层应关闭(或隐藏),不能悬在与触发器脱节的位置。 */
  readonly anchorHidden: boolean;
}

export const ANCHORED_OFFSET = 4;
export const ANCHORED_PADDING = 8;

function splitPlacement(placement: PopoverPlacement): { side: PopoverSide; align: PopoverAlign } {
  const [side, align] = placement.split("-") as [PopoverSide, PopoverAlign | undefined];
  return { side, align: align ?? "center" };
}

function joinPlacement(side: PopoverSide, align: PopoverAlign): PopoverPlacement {
  return (align === "center" ? side : `${side}-${align}`) as PopoverPlacement;
}

/** 首选一侧放不下且另一侧空间更大才翻转;两侧都放不下时留在空间更大的一侧。 */
function resolveSide(input: AnchoredPositionInput, preferred: PopoverSide, offset: number): PopoverSide {
  const { anchor, panel, viewport } = input;
  const below = viewport.height - anchor.bottom - offset;
  const above = anchor.top - offset;
  if (panel.height <= 0) return preferred;
  if (preferred === "bottom") return panel.height > below && above > below ? "top" : "bottom";
  return panel.height > above && below > above ? "bottom" : "top";
}

function alignedLeft(anchor: AnchorRect, panelWidth: number, align: PopoverAlign): number {
  if (align === "start") return anchor.left;
  if (align === "end") return anchor.right - panelWidth;
  return anchor.left + anchor.width / 2 - panelWidth / 2;
}

/** 夹到 [padding, 视口宽 − 面板宽 − padding];面板比视口还宽时贴左边距。 */
function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, Math.max(min, max)));
}

/** 选定一侧在视口内可用的高度(不小于 0)。 */
function availableHeight(input: AnchoredPositionInput, side: PopoverSide, offset: number, padding: number): number {
  const { anchor, viewport } = input;
  const space = side === "bottom" ? viewport.height - anchor.bottom - offset - padding : anchor.top - offset - padding;
  return Math.max(0, space);
}

/**
 * 锚点矩形与视口没有任何交集。零尺寸矩形(未布局 / 无布局引擎的环境)无法判断,按可见处理。
 */
export function isAnchorOutOfView(anchor: AnchorRect, viewport: PanelSize): boolean {
  if (anchor.width === 0 && anchor.height === 0) return false;
  return anchor.bottom <= 0 || anchor.top >= viewport.height || anchor.right <= 0 || anchor.left >= viewport.width;
}

export function computeAnchoredPosition(input: AnchoredPositionInput): AnchoredPosition {
  const offset = input.offset ?? ANCHORED_OFFSET;
  const padding = input.padding ?? ANCHORED_PADDING;
  const { side: preferred, align } = splitPlacement(input.placement ?? "bottom-start");
  const side = resolveSide(input, preferred, offset);
  const { anchor, panel, viewport } = input;
  const maxHeight = availableHeight(input, side, offset, padding);
  // 两侧都放不下时限高到所在一侧,内部滚动;不能再把面板整体顶出视口,让下面的项点不到。
  const height = Math.min(panel.height, maxHeight);
  const rawTop = side === "bottom" ? anchor.bottom + offset : anchor.top - offset - height;
  const top = clamp(rawTop, padding, viewport.height - height - padding);
  const left = clamp(alignedLeft(anchor, panel.width, align), padding, viewport.width - panel.width - padding);
  return { top, left, placement: joinPlacement(side, align), maxHeight, anchorHidden: isAnchorOutOfView(anchor, viewport) };
}

/**
 * 视口内拖动面板(`ViewportPanel` / `useViewportPanel`)的几何模型:纯函数,不碰 DOM。
 *
 * 位置不存绝对坐标,存「停靠」(`Dock`):横向贴左 / 右边,纵向贴底或停在某个 top 值。
 * 视口尺寸、面板高度、主区尺寸一变,都由停靠重算落点,面板不会因为变矮就在下沿上方留一条空带。
 *
 * 可用区域 = 视口(扣边距)∩ 内容栏的横向范围(`anchor`)∩ 主区可视带的纵向范围(`frame`),
 * 上界再让给吸顶页眉(`headerBottoms`),下界让给滚进可视带的页脚(`footerTop`)。
 * 哪些节点算锚点 / 页眉 / 页脚由宿主的 `getBounds()` 量,库只做算术。
 */

export type DockX = "left" | "right";

/** 停靠:横向固定到一条边,纵向贴底或停在某个 top 值。 */
export interface Dock {
  x: DockX;
  y: number | "bottom";
}

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

/** 面板外框能占的区域(视口坐标)。 */
export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface PanelBoundsInput {
  viewport: Size;
  /** 内容栏的左右边界:面板不越出它(于是盖不到旁边的导航栏)。缺省按整个视口宽。 */
  anchor?: { left: number; right: number } | null;
  /** 主区滚动根(外壳 `<main>`)在视口里的上下沿;缺省按整个视口高。 */
  frame?: { top: number; bottom: number } | null;
  /** 随内容滚动的页脚上沿;露进可视带时下界让给它。 */
  footerTop?: number | null;
  /** 吸顶页眉 / 工具条的下沿:取落在视口里最靠下的一条作上界。 */
  headerBottoms?: readonly (number | null | undefined)[];
}

/** 面板与区域边缘之间的空隙。 */
export const PANEL_EDGE_GAP = 8;
/** 松手时离底不超过这个距离就算贴底。 */
export const BOTTOM_SNAP_PX = 64;
/** 键盘微调一次移动的距离。 */
export const NUDGE_PX = 24;

export const DEFAULT_DOCK: Dock = { x: "right", y: "bottom" };

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(value, min), Math.max(min, max));
}

/** 一条量出来的边落在 (0, limit) 里:取不到、非有限数、贴着或越过边缘的都不算。 */
function strictlyInside(edge: number | null | undefined, limit: number): edge is number {
  return edge !== null && edge !== undefined && Number.isFinite(edge) && edge > 0 && edge < limit;
}

/** 纵向下界:主区下沿(在视口内时)或视口底;页脚上沿露在其上时取页脚。 */
export function bottomBoundOf(viewportHeight: number, frameBottom: number | null | undefined, footerTop?: number | null): number {
  const frame = strictlyInside(frameBottom, viewportHeight) ? frameBottom : viewportHeight;
  return strictlyInside(footerTop, frame) ? footerTop : frame;
}

/** 纵向上界:几条「上沿」里落在视口内且最靠下的一条,一条都没有取 0。 */
export function topBoundOf(viewportHeight: number, edges: readonly (number | null | undefined)[]): number {
  let bound = 0;
  for (const edge of edges) {
    if (strictlyInside(edge, viewportHeight)) bound = Math.max(bound, edge);
  }
  return bound;
}

export function panelBounds({ viewport, anchor = null, frame = null, footerTop = null, headerBottoms = [] }: PanelBoundsInput): Bounds {
  const viewLeft = PANEL_EDGE_GAP;
  const viewRight = Math.max(viewLeft, viewport.width - PANEL_EDGE_GAP);
  const left = anchor ? clamp(anchor.left, viewLeft, viewRight) : viewLeft;
  const right = anchor ? clamp(anchor.right, left, viewRight) : viewRight;
  const bottom = bottomBoundOf(viewport.height, frame?.bottom, footerTop) - PANEL_EDGE_GAP;
  const top = topBoundOf(viewport.height, [frame?.top, ...headerBottoms]) + PANEL_EDGE_GAP;
  return { left, top, right, bottom: Math.max(top, bottom) };
}

/** 左上角横向能到的最大值。 */
function maxLeft(size: Size, bounds: Bounds): number {
  return Math.max(bounds.left, bounds.right - size.width);
}

/**
 * 左上角纵向能到的范围(`max` = 贴底时的 top)。面板比可用带还高时只剩一个值,
 * 钉的是下沿:宁可上边被页眉遮一点,也不穿过主区下沿(组件同时按带高限制面板高度)。
 */
export function topRangeOf(size: Size, bounds: Bounds): { min: number; max: number } {
  const atBottom = bounds.bottom - size.height;
  if (atBottom <= bounds.top) return { min: atBottom, max: atBottom };
  return { min: bounds.top, max: atBottom };
}

/** 把任意落点拉回可用区域(拖动中每一帧都走它)。 */
export function clampPoint(point: Point, size: Size, bounds: Bounds): Point {
  const range = topRangeOf(size, bounds);
  return { x: clamp(point.x, bounds.left, maxLeft(size, bounds)), y: clamp(point.y, range.min, range.max) };
}

/** 由停靠算落点。 */
export function pointOf(dock: Dock, size: Size, bounds: Bounds): Point {
  const range = topRangeOf(size, bounds);
  const x = dock.x === "left" ? bounds.left : maxLeft(size, bounds);
  const y = dock.y === "bottom" ? range.max : clamp(dock.y, range.min, range.max);
  return { x, y };
}

/** 松手:横向吸到更近的一条边,离底不超过 `BOTTOM_SNAP_PX` 就贴底,否则纵向留在原处。 */
export function snapTo(point: Point, size: Size, bounds: Bounds): Dock {
  const inside = clampPoint(point, size, bounds);
  const centre = inside.x + size.width / 2;
  const x: DockX = centre < (bounds.left + bounds.right) / 2 ? "left" : "right";
  const bottomTop = topRangeOf(size, bounds).max;
  return { x, y: inside.y >= bottomTop - BOTTOM_SNAP_PX ? "bottom" : inside.y };
}

function stepOf(key: string): number | null {
  if (key === "ArrowUp") return -NUDGE_PX;
  if (key === "ArrowDown") return NUDGE_PX;
  return null;
}

/**
 * 键盘微调:←/→ 换边,↑/↓ 按 `NUDGE_PX` 移动;不是方向键返回 null。
 * 不走松手的底部磁吸(一步 24px 出不了 64px 磁吸带,贴底的面板会永远按不上去);
 * 只有正好落在下界上才记成贴底。
 */
export function nudgeDock(dock: Dock, key: string, point: Point, size: Size, bounds: Bounds): Dock | null {
  if (key === "ArrowLeft") return { ...dock, x: "left" };
  if (key === "ArrowRight") return { ...dock, x: "right" };
  const step = stepOf(key);
  if (step === null) return null;
  const range = topRangeOf(size, bounds);
  const y = clamp(point.y + step, range.min, range.max);
  return { ...dock, y: y >= range.max ? "bottom" : y };
}

/** 会话存档解析:坏数据一律当没存过(返回 null),不让一条脏记录把面板甩出屏幕。 */
export function parseDock(raw: string | null | undefined): Dock | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const { x, y } = value as { x?: unknown; y?: unknown };
  if (x !== "left" && x !== "right") return null;
  if (y === "bottom" || (typeof y === "number" && Number.isFinite(y))) return { x, y };
  return null;
}

export function serializeDock(dock: Dock): string {
  return JSON.stringify(dock);
}

export function sameDock(a: Dock, b: Dock): boolean {
  return a.x === b.x && a.y === b.y;
}

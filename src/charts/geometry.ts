/**
 * 图表几何(纯函数,无 React / DOM):刻度、比例尺、分类带、扇区与折线路径;堆叠 / 双轴 / 色阶 / 图例见 `series-geometry.ts`。
 * 组件只负责量宽度与绘制;所有可单测的数学都在这里。
 */
import type { ChartPoint } from "./types";

/** SSR / 首帧还没量到宽度时的兜底宽度。 */
export const FALLBACK_WIDTH = 640;
/** 坐标轴 / 柱标签字号。 */
export const AXIS_FONT = 11;
/** 饼图图例字号。 */
export const LEGEND_FONT = 12;
/** 提示框尺寸估算:未测量前用来夹紧,避免首帧溢出。 */
export const TOOLTIP_ESTIMATE: { width: number; height: number } = { width: 168, height: 64 };
/** 光标到提示框的偏移。 */
export const TOOLTIP_OFFSET = 12;

export interface Point2D {
  x: number;
  y: number;
}

// ───────────────────────── 数值 ─────────────────────────

/** 柱 / 条的绘制值:缺失(null / NaN / ±Infinity)按 0;负值保留,从 0 线向下 / 向左画。 */
export function barValue(point: ChartPoint): number {
  const value = point.value;
  return value !== null && Number.isFinite(value) ? value : 0;
}

/** 折线用:缺失(null / NaN / ±Infinity)返回 null(断开);负值保留,画在 0 线以下。 */
export function lineValue(point: ChartPoint): number | null {
  const value = point.value;
  return value === null || !Number.isFinite(value) ? null : value;
}

/** 饼图扇区值:份额不能为负,缺失与负值按 0(不画扇区,图例保留)。 */
export function pieValue(point: ChartPoint): number {
  return Math.max(0, barValue(point));
}

export function pieTotal(data: readonly ChartPoint[]): number {
  return data.reduce((sum, point) => sum + pieValue(point), 0);
}

function roundNoise(value: number): number {
  return Number(value.toPrecision(12));
}

export interface NiceTicks {
  /** 轴下沿(≤ 0 且 ≤ 数据最小值);全是非负数据时为 0。 */
  min: number;
  /** 轴上沿(≥ 0 且 ≥ 数据最大值)。 */
  max: number;
  step: number;
  /** min … max,等距;`niceTicks` 必含 0,`domainTicks` 不一定。 */
  ticks: number[];
}

const NICE_STEPS = [1, 2, 2.5, 5, 10] as const;
const NICE_INTEGER_STEPS = [1, 2, 5, 10] as const;

/** 不小于 `rawStep` 的「好看」步长(1 / 2 / 2.5 / 5 × 10ⁿ;`integer` 时不取 2.5、至少 1)。 */
export function niceStep(rawStep: number, integer = false): number {
  if (!(rawStep > 0) || !Number.isFinite(rawStep)) return integer ? 1 : 0.25;
  const steps = integer ? NICE_INTEGER_STEPS : NICE_STEPS;
  const base = 10 ** Math.floor(Math.log10(rawStep));
  const norm = rawStep / base;
  const picked = steps.find((candidate) => norm <= candidate + 1e-9) ?? 10;
  const step = picked * base;
  return integer ? Math.max(1, step) : step;
}

function finiteOr(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) ? value : fallback;
}

/**
 * 含 0 的「好看」刻度:步长取 1 / 2 / 2.5 / 5 × 10ⁿ,上沿 = 步长 × ⌈最大值 / 步长⌉,
 * 下沿 = 步长 × ⌊`min` / 步长⌋(`min` 缺省 0;有负值时轴向 0 线以下延伸,0 总在刻度里)。
 * `integer`(计数轴)步长恒为整数,不会出现 0.5 个客户。没有非零范围时给出 0 起的空轴。
 */
export function niceTicks(rawMax: number, options: { count?: number; integer?: boolean; min?: number } = {}): NiceTicks {
  const count = Math.max(1, Math.floor(options.count ?? 4));
  const integer = options.integer ?? false;
  const high = Math.max(0, finiteOr(rawMax, 0));
  const low = Math.min(0, finiteOr(options.min, 0));
  const span = high - low;
  if (!(span > 0)) {
    const step = niceStep(0, integer);
    const ticks = Array.from({ length: count + 1 }, (_, index) => roundNoise(index * step));
    return { min: 0, max: ticks[ticks.length - 1] ?? step, step, ticks };
  }
  const step = niceStep(span / count, integer);
  const below = Math.ceil(roundNoise(-low / step));
  const above = Math.ceil(roundNoise(high / step));
  const intervals = Math.max(1, below + above);
  const ticks = Array.from({ length: intervals + 1 }, (_, index) => roundNoise((index - below) * step) || 0);
  return { min: ticks[0] ?? 0, max: ticks[ticks.length - 1] ?? step, step, ticks };
}

/**
 * 固定范围的刻度(`valueDomain`):轴恰好是 `domain`,刻度取范围内步长的整倍数(端点不在整倍数上时不另加刻度)。
 * 数据超出范围时,超出的一侧延伸到下一个整倍数,不裁数据。不要求含 0(折线的比率 / 分数轴)。
 */
export function domainTicks(domain: readonly [number, number], dataMin: number, dataMax: number, options: { count?: number; integer?: boolean } = {}): NiceTicks {
  const count = Math.max(1, Math.floor(options.count ?? 4));
  const integer = options.integer ?? false;
  const low = Math.min(finiteOr(domain[0], 0), finiteOr(domain[1], 0));
  const high = Math.max(finiteOr(domain[0], 0), finiteOr(domain[1], 0));
  if (!(high > low)) return niceTicks(Math.max(high, finiteOr(dataMax, 0)), { integer, min: Math.min(low, finiteOr(dataMin, 0)) });
  const step = niceStep((high - low) / count, integer);
  const min = finiteOr(dataMin, low) < low ? roundNoise(Math.floor(dataMin / step) * step) : low;
  const max = finiteOr(dataMax, high) > high ? roundNoise(Math.ceil(dataMax / step) * step) : high;
  const first = Math.ceil(roundNoise(min / step));
  const last = Math.floor(roundNoise(max / step));
  const ticks = Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => roundNoise((first + index) * step) || 0);
  return { min, max, step, ticks };
}

/** 轴上沿:`niceMax(9500) === 10000`。 */
export function niceMax(raw: number): number {
  return niceTicks(raw).max;
}

// ───────────────────────── 比例尺 / 分类带 ─────────────────────────

/** 线性比例尺:domain → range(domain 退化时落在 range 起点)。 */
export function linearScale(domain: readonly [number, number], range: readonly [number, number]): (value: number) => number {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const span = d1 - d0;
  if (span === 0) return () => r0;
  return (value) => r0 + ((value - d0) / span) * (r1 - r0);
}

export interface Band {
  index: number;
  /** 槽(含内边距)起点与宽度。 */
  slotStart: number;
  slotSize: number;
  /** 实际条 / 柱的起点与宽度(槽内居中)。 */
  start: number;
  size: number;
  center: number;
}

/**
 * 把 [start, end] 等分成 count 个槽,每槽里放一根居中的条。
 * `padding` 是条两侧留白占槽宽的比例;`maxSize` 限制单条最大宽度(数据很少时不画成巨柱)。
 */
export function bandLayout(
  count: number,
  start: number,
  end: number,
  options: { padding?: number; maxSize?: number } = {},
): Band[] {
  if (count <= 0) return [];
  const padding = Math.min(Math.max(options.padding ?? 0.25, 0), 0.9);
  const slotSize = (end - start) / count;
  const size = Math.min(slotSize * (1 - padding), options.maxSize ?? Number.POSITIVE_INFINITY);
  return Array.from({ length: count }, (_, index) => {
    const slotStart = start + index * slotSize;
    const center = slotStart + slotSize / 2;
    return { index, slotStart, slotSize, start: center - size / 2, size, center };
  });
}

/** 折线:按 x 像素吸附最近的数据点;空数组返回 -1。 */
export function nearestIndexByX(xs: readonly number[], x: number): number {
  let best = -1;
  let bestDistance = Number.POSITIVE_INFINITY;
  xs.forEach((candidate, index) => {
    const distance = Math.abs(candidate - x);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  return best;
}

// ───────────────────────── 路径 ─────────────────────────

/**
 * 折线分段:`null` 点断开(`connectNulls` 时跨过去连线)。
 * 只含一个点的段是「孤点」,线画不出来,组件应改画圆点。
 */
export function lineSegments(points: readonly (Point2D | null)[], connectNulls = false): Point2D[][] {
  const segments: Point2D[][] = [];
  let current: Point2D[] = [];
  for (const point of points) {
    if (point) {
      current.push(point);
    } else if (!connectNulls && current.length > 0) {
      segments.push(current);
      current = [];
    }
  }
  if (current.length > 0) segments.push(current);
  return segments;
}

/** 分段 → SVG path(`M x y L x y …`,每段一个 M)。 */
export function linePath(segments: readonly (readonly Point2D[])[]): string {
  return segments
    .map((segment) => segment.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" "))
    .join(" ");
}

export interface PieGeometry {
  cx: number;
  cy: number;
  outer: number;
  inner: number;
}

export interface PieSlice {
  index: number;
  /** 扇区路径;值为 0 的扇区为 null(不画)。 */
  d: string | null;
  /** 单一类别占 100%:路径由两段 180° 弧拼成。 */
  fullCircle: boolean;
  ratio: number;
  point: ChartPoint;
  fill: string;
}

/** 序列色循环取色;`colors` 为空时退回 currentColor。 */
export function seriesColor(colors: readonly string[], index: number): string {
  return colors.length > 0 ? colors[index % colors.length] ?? "currentColor" : "currentColor";
}

/** 满环:SVG 的单段 A 画不了 360°,外圈 / 内圈各用两段 180° 弧,内圈反向挖空。 */
function fullRingPath({ cx, cy, outer, inner }: PieGeometry): string {
  return [
    `M ${cx + outer} ${cy}`,
    `A ${outer} ${outer} 0 1 1 ${cx - outer} ${cy}`,
    `A ${outer} ${outer} 0 1 1 ${cx + outer} ${cy}`,
    `L ${cx + inner} ${cy}`,
    `A ${inner} ${inner} 0 1 0 ${cx - inner} ${cy}`,
    `A ${inner} ${inner} 0 1 0 ${cx + inner} ${cy}`,
    "Z",
  ].join(" ");
}

function arcPath({ cx, cy, outer, inner }: PieGeometry, start: number, end: number): string {
  const large = end - start > Math.PI ? 1 : 0;
  const at = (radius: number, angle: number): string =>
    `${cx + radius * Math.cos(angle)} ${cy + radius * Math.sin(angle)}`;
  return [
    `M ${at(outer, start)}`,
    `A ${outer} ${outer} 0 ${large} 1 ${at(outer, end)}`,
    `L ${at(inner, end)}`,
    `A ${inner} ${inner} 0 ${large} 0 ${at(inner, start)}`,
    "Z",
  ].join(" ");
}

/**
 * 环形 / 饼图扇区,自 12 点钟方向顺时针。`total` 是各值之和(用 `pieTotal`);
 * total ≤ 0 时返回空数组。
 */
export function pieSlices(
  data: readonly ChartPoint[],
  total: number,
  geometry: PieGeometry,
  colors: readonly string[] = [],
): PieSlice[] {
  if (!(total > 0)) return [];
  let angle = -Math.PI / 2;
  return data.map((point, index) => {
    const ratio = pieValue(point) / total;
    const fill = seriesColor(colors, index);
    if (ratio >= 0.9999) return { index, d: fullRingPath(geometry), fullCircle: true, ratio, point, fill };
    const start = angle;
    angle += ratio * Math.PI * 2;
    return { index, d: ratio > 0 ? arcPath(geometry, start, angle) : null, fullCircle: false, ratio, point, fill };
  });
}

// ───────────────────────── 标签 / 刻度 ─────────────────────────

/** 全角 / CJK 区段:这些字形按 1em 估宽,其余按 0.55em。 */
const WIDE_GLYPH = /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/;

function glyphAdvance(char: string, fontSize: number): number {
  return WIDE_GLYPH.test(char) ? fontSize : fontSize * 0.55;
}

export function labelWidth(label: string, fontSize: number): number {
  let total = 0;
  for (const char of label) total += glyphAdvance(char, fontSize);
  return total;
}

/** 按可用像素宽度截断标签,超出补「…」;放不下任何字返回空串。 */
export function fitLabel(label: string, maxWidth: number, fontSize: number): string {
  if (!label || maxWidth <= 0) return "";
  if (labelWidth(label, fontSize) <= maxWidth) return label;
  const ellipsis = fontSize * 0.55;
  let used = 0;
  let out = "";
  for (const char of label) {
    const advance = glyphAdvance(char, fontSize);
    if (used + advance + ellipsis > maxWidth) break;
    out += char;
    used += advance;
  }
  return out ? `${out}…` : "";
}

// ───────────────────────── 布局 / 键 / 提示框 ─────────────────────────

/** 标签槽里标签到条轨的间隙 + 到左缘的留白。 */
const BAR_LABEL_GUTTER = 16;
/** 标签槽下限:再短的标签也留出一个数字刻度的宽度。 */
const BAR_LABEL_MIN = 40;

/**
 * 横向条图左侧标签槽宽度:上限随图宽(30%,夹在 88–260,长标签在槽里截断);给了 `labels` 就按最长标签收窄
 * (短名称不再被推到离左缘两百多像素处,条轨吃满剩下的宽度),不给 = 取上限。
 */
export function barPadLeft(width: number, labels?: readonly string[], fontSize: number = AXIS_FONT): number {
  const cap = Math.round(Math.min(Math.max(width * 0.3, 88), 260));
  if (!labels) return cap;
  const longest = labels.reduce((widest, label) => Math.max(widest, labelWidth(label, fontSize)), 0);
  return Math.min(cap, Math.max(BAR_LABEL_MIN, Math.ceil(longest) + BAR_LABEL_GUTTER));
}

export interface BarHeightOptions {
  min?: number;
  max?: number;
  row?: number;
  pad?: number;
}

/**
 * 横向条图高度随行数增长,夹在 [min, max](默认 120–360,行高 28)。
 * 到上限后行高压到 18px 仍放不下时,`BarChart` 的图区在这个高度内纵向滚动,不会溢出。
 */
export function barChartHeight(itemCount: number, options: BarHeightOptions = {}): number {
  const { min = 120, max = 360, row = 28, pad = 24 } = options;
  if (itemCount <= 0) return min;
  return Math.min(max, Math.max(min, itemCount * row + pad));
}

/** series → 色板下标(按首次出现顺序);无 series 的点归到 `""`。 */
export function seriesColorMap(data: readonly ChartPoint[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const point of data) {
    const key = point.series ?? "";
    if (!map.has(key)) map.set(key, map.size);
  }
  return map;
}

/** 指标 + 数据代次的键(FNV-1a):变了就重播淡入淡出并清掉提示框。 */
export function chartTransitionKey(metricKey: string | undefined, data: readonly ChartPoint[]): string {
  let hash = 2166136261;
  for (const point of data) {
    const token = `${point.label}\u0000${point.value}\u0000${point.series ?? ""}\u0001`;
    for (let index = 0; index < token.length; index += 1) {
      hash ^= token.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
  }
  return `${metricKey ?? "metric"}:${data.length}:${hash >>> 0}`;
}

const EDGE = 4;

function clampAxis(cursor: number, container: number, size: number, offset: number): number {
  let position = cursor + offset;
  if (position + size > container - EDGE) position = cursor - offset - size;
  return Math.max(EDGE, Math.min(position, Math.max(EDGE, container - size - EDGE)));
}

/** 提示框相对光标定位并夹在容器内:靠右翻到光标左侧,靠下翻到上方。 */
export function clampTooltipPosition(
  cursor: Point2D,
  container: { width: number; height: number },
  tooltip: { width: number; height: number } = TOOLTIP_ESTIMATE,
  offset: number = TOOLTIP_OFFSET,
): { left: number; top: number } {
  return {
    left: clampAxis(cursor.x, container.width, tooltip.width, offset),
    top: clampAxis(cursor.y, container.height, tooltip.height, offset),
  };
}

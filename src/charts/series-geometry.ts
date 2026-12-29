/**
 * 多序列图表的几何(纯函数,无 React / DOM):分类堆叠、双轴刻度对齐、色阶分档、面积路径、常驻圆点、未完成期切分、图例排布。
 * 单序列的刻度 / 比例尺 / 分类带在 `geometry.ts`。
 */
import { barValue, labelWidth, fitLabel, niceStep, type NiceTicks, type Point2D } from "./geometry";
import type { ChartPoint } from "./types";

// ───────────────────────── 分类 / 堆叠 ─────────────────────────

/** 一段柱 / 条:`start` → `end` 是数值区间(从 0 线起,负值向下 / 向左)。 */
export interface StackSegment {
  /** 在 `data` 里的下标(`data-point-*` 取它)。 */
  pointIndex: number;
  /** 键盘 / 悬停顺序下标:分类优先,分类内按序列首次出现顺序。 */
  order: number;
  /** 所在分类的序号。 */
  category: number;
  point: ChartPoint;
  /** 序列名;无 `series` 的点为 `""`。 */
  series: string;
  value: number;
  start: number;
  end: number;
}

export interface CategoryStack {
  /** 分类序号(x 轴 / 行)。 */
  index: number;
  label: string;
  segments: StackSegment[];
  /** 各段之和(正负相抵)。 */
  total: number;
  /** 正值段之和 / 负值段之和(≤ 0),定轴范围。 */
  positive: number;
  negative: number;
}

export interface CategoryStacks {
  categories: CategoryStack[];
  /** 出现过的序列名(首次出现顺序;无 `series` 的点归到 `""`)。 */
  series: string[];
  /** 按 `order` 排好的全部段。 */
  segments: StackSegment[];
  /** 所有段的数值范围(含 0):`stacked` 时是各分类正 / 负累计的极值。 */
  min: number;
  max: number;
}

function seriesOrder(data: readonly ChartPoint[]): string[] {
  const seen = new Set<string>();
  for (const point of data) seen.add(point.series ?? "");
  return [...seen];
}

/** 不堆叠:每个点是一个分类、一段柱(0 → 值)。 */
function singleStacks(data: readonly ChartPoint[]): CategoryStack[] {
  return data.map((point, index) => {
    const value = barValue(point);
    const segment: StackSegment = { pointIndex: index, order: index, category: index, point, series: point.series ?? "", value, start: 0, end: value };
    return { index, label: point.label, segments: [segment], total: value, positive: Math.max(0, value), negative: Math.min(0, value) };
  });
}

interface StackDraft {
  label: string;
  entries: { point: ChartPoint; pointIndex: number }[];
}

function groupByLabel(data: readonly ChartPoint[]): StackDraft[] {
  const map = new Map<string, StackDraft>();
  data.forEach((point, pointIndex) => {
    const draft = map.get(point.label) ?? { label: point.label, entries: [] };
    draft.entries.push({ point, pointIndex });
    map.set(point.label, draft);
  });
  return [...map.values()];
}

/** 一个分类内按序列顺序叠段:正值从 0 往上累、负值从 0 往下累(正负各自成堆,不互相抵消)。 */
function stackOne(draft: StackDraft, index: number, rank: ReadonlyMap<string, number>, firstOrder: number): CategoryStack {
  const entries = [...draft.entries].sort((a, b) => (rank.get(a.point.series ?? "") ?? 0) - (rank.get(b.point.series ?? "") ?? 0));
  let positive = 0;
  let negative = 0;
  const segments = entries.map(({ point, pointIndex }, offset): StackSegment => {
    const value = barValue(point);
    const base = value < 0 ? negative : positive;
    if (value < 0) negative += value;
    else positive += value;
    return { pointIndex, order: firstOrder + offset, category: index, point, series: point.series ?? "", value, start: base, end: base + value };
  });
  return { index, label: draft.label, segments, total: positive + negative, positive, negative };
}

/**
 * 把数据整理成分类:`stacked` 时同 `label` 的点叠成一根柱(按 `series` 首次出现顺序自下而上,负值另起一堆向下);
 * 否则每个点自成一个分类。返回值同时给出轴范围与键盘顺序。
 */
export function categoryStacks(data: readonly ChartPoint[], stacked = false): CategoryStacks {
  const series = seriesOrder(data);
  let categories: CategoryStack[];
  if (stacked) {
    const rank = new Map(series.map((name, index) => [name, index]));
    let order = 0;
    categories = groupByLabel(data).map((draft, index) => {
      const stack = stackOne(draft, index, rank, order);
      order += stack.segments.length;
      return stack;
    });
  } else {
    categories = singleStacks(data);
  }
  const segments = categories.flatMap((category) => category.segments);
  const min = Math.min(0, ...categories.map((category) => category.negative));
  const max = Math.max(0, ...categories.map((category) => category.positive));
  return { categories, series, segments, min, max };
}

// ───────────────────────── 双轴 ─────────────────────────

/**
 * 副轴刻度与主轴对齐:网格线条数、0 线位置都与主轴相同,只换步长。
 * 主轴 0 线以上 / 以下各有 p / q 格,副轴步长取「好看」且满足 p × 步长 ≥ 最大值、q × 步长 ≥ −最小值;
 * 副轴需要的一侧主轴没有格子(例如主轴全正、副轴有负值)时对不齐,退回副轴自己的 `niceTicks`。
 */
export function alignedTicks(primary: NiceTicks, rawMin: number, rawMax: number, integer = false): NiceTicks | null {
  const above = primary.ticks.filter((tick) => tick > 0).length;
  const below = primary.ticks.filter((tick) => tick < 0).length;
  const high = Math.max(0, finiteOrZero(rawMax));
  const low = Math.min(0, finiteOrZero(rawMin));
  if (!sideFits(high, above) || !sideFits(-low, below)) return null;
  const step = niceStep(Math.max(perInterval(high, above), perInterval(-low, below)), integer);
  const scale = primary.step > 0 ? step / primary.step : 0;
  const ticks = primary.ticks.map((tick) => Number((tick * scale).toPrecision(12)) || 0);
  return { min: ticks[0] ?? 0, max: ticks[ticks.length - 1] ?? 0, step, ticks };
}

function finiteOrZero(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

/** 这一侧有数据(`extent` > 0)时,主轴这一侧必须有格子。 */
function sideFits(extent: number, intervals: number): boolean {
  return extent <= 0 || intervals > 0;
}

function perInterval(extent: number, intervals: number): number {
  return intervals > 0 ? extent / intervals : 0;
}

// ───────────────────────── 色阶 ─────────────────────────

/** 顺序色阶分档:`value` 在 [min, max] 里等分成 `steps` 档,返回 0(最浅)… steps − 1(最深)。 */
export function sequentialIndex(value: number, min: number, max: number, steps: number): number {
  if (steps <= 1 || !(max > min) || !Number.isFinite(value)) return Math.max(0, steps - 1);
  const ratio = (Math.min(Math.max(value, min), max) - min) / (max - min);
  return Math.min(steps - 1, Math.floor(ratio * steps));
}

/**
 * 有序分类分档:第 `position` 个分类(共 `count` 个)在 `steps` 档里均匀铺开,首个最浅、末个最深;
 * 只有一个分类时取最深档(同 `sequentialIndex` 的退化情形)。
 */
export function ordinalIndex(position: number, count: number, steps: number): number {
  if (steps <= 1 || count <= 1) return Math.max(0, steps - 1);
  const clamped = Math.min(Math.max(position, 0), count - 1);
  return Math.round((clamped * (steps - 1)) / (count - 1));
}

export type DivergingSide = "negative" | "mid" | "positive";

/**
 * 发散色阶分档:0 → `mid`;正 / 负按 |值| / `maxAbs` 等分成 `steps` 档,返回 0(靠近中点、最浅)… steps − 1(最深)。
 */
export function divergingIndex(value: number, maxAbs: number, steps: number): { side: DivergingSide; index: number } {
  if (!Number.isFinite(value) || value === 0 || !(maxAbs > 0)) return { side: "mid", index: 0 };
  const index = Math.min(steps - 1, Math.floor((Math.min(Math.abs(value), maxAbs) / maxAbs) * steps - 1e-9));
  return { side: value < 0 ? "negative" : "positive", index: Math.max(0, index) };
}

// ───────────────────────── 面积 / 未完成期 ─────────────────────────

/** 面积:每段折线下方到 `baseline`(0 线的 y)闭合成一块;孤点没有面积。 */
export function areaPath(segments: readonly (readonly Point2D[])[], baseline: number): string {
  return segments
    .filter((segment) => segment.length > 1)
    .map((segment) => {
      const first = segment[0] as Point2D;
      const last = segment[segment.length - 1] as Point2D;
      const top = segment.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
      return `${top} L ${last.x} ${baseline} L ${first.x} ${baseline} Z`;
    })
    .join(" ");
}

/** 折线相邻点的像素间距至少这么宽,才在每个点上画常驻圆点;更密时只画线,悬停 / 键盘聚焦的点才出圆点。 */
export const DOT_MIN_SPACING = 24;

/**
 * 常驻圆点的下标:点间距 `spacing` ≥ `DOT_MIN_SPACING` 时为全部有值点;更密时只留孤点
 * (前后都缺失、线画不出来的点;`connectNulls` 时只有全图唯一的有值点),否则它会完全看不见。
 */
export function restingDots(points: readonly (Point2D | null)[], spacing: number, connectNulls = false): Set<number> {
  const valued = points.flatMap((point, index) => (point ? [index] : []));
  if (spacing >= DOT_MIN_SPACING) return new Set(valued);
  if (connectNulls) return new Set(valued.length === 1 ? valued : []);
  return new Set(valued.filter((index) => !points[index - 1] && !points[index + 1]));
}

export interface IncompleteSplit<T> {
  /** 完成期:下标 < `from` 的点,其余置 null。 */
  complete: (T | null)[];
  /** 未完成期:从 `from` 前最后一个有值的点(把两段接上)到末尾,其余置 null。 */
  incomplete: (T | null)[];
}

/**
 * 「最后一段虚线」:把点列在 `from`(第一个未完成期下标)处切开。`from` 越界或 < 0 时全部算完成期。
 * 未完成段带上前一个有值的点,实线与虚线首尾相接、不留缺口。
 */
export function splitIncomplete<T>(points: readonly (T | null)[], from: number): IncompleteSplit<T> {
  if (!(from >= 0) || from >= points.length) return { complete: [...points], incomplete: points.map(() => null) };
  let bridge = -1;
  for (let index = from - 1; index >= 0; index -= 1) {
    if (points[index] !== null && points[index] !== undefined) {
      bridge = index;
      break;
    }
  }
  return {
    complete: points.map((point, index) => (index < from ? point : null)),
    incomplete: points.map((point, index) => (index >= from || index === bridge ? point : null)),
  };
}

/** `incompleteFrom` 标签 → 第一个未完成期的分类下标;找不到返回 -1。 */
export function incompleteIndex(labels: readonly string[], incompleteFrom: string | undefined): number {
  return incompleteFrom === undefined ? -1 : labels.indexOf(incompleteFrom);
}

// ───────────────────────── 图例 ─────────────────────────

export interface LegendSlot {
  /** 在原 `labels` 里的下标。 */
  index: number;
  /** 色块左边的 x。 */
  x: number;
  /** 截断后的文字。 */
  text: string;
  /** 色块 + 文字的总宽。 */
  width: number;
}

export interface LegendRowLayout {
  slots: LegendSlot[];
  /** 放不下而省略的项数(写成「+N」)。 */
  hidden: number;
}

export interface LegendRowOptions {
  fontSize: number;
  /** 色块宽 + 色块与文字间距。 */
  swatch: number;
  /** 项与项之间的间距。 */
  gap: number;
  /** 「+N」预留宽度。 */
  moreWidth: number;
}

/**
 * 单行图例:自左向右排,单项文字最长占 `maxWidth` 的一半(超出截断);全部放得下就全排,
 * 否则贪心排到放不下为止,并给「+N」留出位置。
 */
export function legendRow(labels: readonly string[], maxWidth: number, options: LegendRowOptions): LegendRowLayout {
  const { fontSize, swatch, gap, moreWidth } = options;
  const texts = labels.map((label) => fitLabel(label, maxWidth / 2, fontSize));
  const widths = texts.map((text) => swatch + labelWidth(text, fontSize));
  const total = widths.reduce((sum, width) => sum + width, 0) + gap * Math.max(0, widths.length - 1);
  const budget = total <= maxWidth ? maxWidth : maxWidth - moreWidth;
  const slots: LegendSlot[] = [];
  let x = 0;
  for (let index = 0; index < texts.length; index += 1) {
    const width = widths[index] ?? 0;
    if (x + width > budget && slots.length > 0) break;
    slots.push({ index, x, text: texts[index] ?? "", width });
    x += width + gap;
  }
  return { slots, hidden: texts.length - slots.length };
}

/**
 * 柱 / 条的取色规则(纯函数):堆叠按序列、色阶按值或按分类顺序、否则按 `series` / 主色 / 色板循环。
 * 色值一律是 `CHART_TOKENS` 的 CSS 变量串,主题 / 明暗切换时实时跟随。
 */
import { CHART_TOKENS } from "../chart-theme";
import { seriesColor } from "./geometry";
import { divergingIndex, ordinalIndex, sequentialIndex, type CategoryStacks, type StackSegment } from "./series-geometry";
import { incompleteLegendItem, type ChartLegendItem } from "./legend";
import type { ChartRamp } from "./types";

export interface SegmentFillOptions {
  stacked: boolean;
  ramp: ChartRamp | undefined;
  primary: string;
  /** 宿主显式给的单色。 */
  color: string | undefined;
  palette: readonly string[];
  /** 无 `series`、无色阶时:`primary` = 全部主色(柱);`cycle` = 按行循环取色板色(条),有 `color` 时全部同色。 */
  fallback: "primary" | "cycle";
}

function rampFills(stacks: CategoryStacks, ramp: ChartRamp): string[] {
  const { segments } = stacks;
  if (ramp === "ordinal") {
    const steps = CHART_TOKENS.sequential;
    const count = stacks.categories.length;
    return segments.map((segment) => steps[ordinalIndex(segment.category, count, steps.length)] ?? CHART_TOKENS.diverging.mid);
  }
  const values = segments.map((segment) => segment.value);
  if (ramp === "sequential") {
    const steps = CHART_TOKENS.sequential;
    const min = Math.min(...values);
    const max = Math.max(...values);
    return values.map((value) => steps[sequentialIndex(value, min, max, steps.length)] ?? CHART_TOKENS.diverging.mid);
  }
  const { negative, positive, mid } = CHART_TOKENS.diverging;
  const maxAbs = Math.max(0, ...values.map(Math.abs));
  return values.map((value) => {
    const slot = divergingIndex(value, maxAbs, positive.length);
    if (slot.side === "mid") return mid;
    return (slot.side === "negative" ? negative : positive)[slot.index] ?? mid;
  });
}

/** 每段的填充色,按 `segment.order` 下标。 */
export function segmentFills(stacks: CategoryStacks, options: SegmentFillOptions): string[] {
  const { segments } = stacks;
  const rank = new Map(stacks.series.map((name, index) => [name, index]));
  const bySeries = (segment: StackSegment): string => seriesColor(options.palette, rank.get(segment.series) ?? 0);
  if (options.stacked) return segments.map(bySeries);
  if (options.ramp && segments.length > 0) return rampFills(stacks, options.ramp);
  const named = segments.some((segment) => segment.point.series !== undefined);
  if (named && options.fallback === "primary") return segments.map(bySeries);
  if (options.fallback === "cycle") return segments.map((segment) => options.color ?? seriesColor(options.palette, segment.order));
  return segments.map(() => options.primary);
}

export interface SeriesLegendEntry {
  label: string;
  color: string;
}

/** 序列图例:有两个及以上具名序列,且颜色真的按序列分(堆叠 / 柱按 `series` 取色)时才有;无名序列不进图例。 */
export function seriesLegend(stacks: CategoryStacks, options: SegmentFillOptions): SeriesLegendEntry[] {
  const bySeries = options.stacked || (!options.ramp && options.fallback === "primary");
  const named = stacks.series.filter((name) => name !== "");
  if (!bySeries || named.length < 2) return [];
  return stacks.series.flatMap((name, index) => (name === "" ? [] : [{ label: name, color: seriesColor(options.palette, index) }]));
}

/** 图例项:序列(按序列取色时)+ 未完成期(虚线色块)。 */
export function legendItems(stacks: CategoryStacks, options: SegmentFillOptions, incomplete: string | null): ChartLegendItem[] {
  const items: ChartLegendItem[] = seriesLegend(stacks, options).map((entry) => ({ ...entry, mark: "square" as const }));
  if (incomplete) items.push(incompleteLegendItem(incomplete));
  return items;
}

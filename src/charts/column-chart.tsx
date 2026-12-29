"use client";

import { memo, useCallback, useMemo } from "react";

import { CHART_HEIGHT } from "../chart-theme";
import { AxisX, AxisY, valueAxis, valueAxisPad, zeroBasedDomain, type ValueAxis } from "./axis";
import { INCOMPLETE_DASH, INCOMPLETE_FILL_OPACITY, ChartSurface, dimOpacity, plotTop, useChartShell, type ChartShell } from "./chart-shell";
import { legendItems, segmentFills, type SegmentFillOptions } from "./fills";
import { bandLayout, linearScale, type Band, type Point2D } from "./geometry";
import { useMarkHandlers, type ChartMarkHandlers } from "./interaction";
import { ChartLegendRow } from "./legend";
import { ReferenceLines, referenceValues, type ReferenceFrame } from "./reference-lines";
import { categoryStacks, incompleteIndex, type StackSegment } from "./series-geometry";
import { stackSummary, useStackModel } from "./stack-model";
import type { ColumnChartProps } from "./types";

const PAD = { right: 12, top: 12, bottom: 28 } as const;
/** 柱两侧留白占槽宽的比例;数据很少时单柱最宽 48px。 */
const BAND = { padding: 0.28, maxSize: 48 } as const;

export interface ColumnLayout {
  axis: ValueAxis;
  left: number;
  right: number;
  top: number;
  bottom: number;
  legendY: number;
  /** 每个分类一个槽。 */
  bands: Band[];
  y: (value: number) => number;
}

export interface ColumnLayoutInput {
  categories: number;
  min: number;
  max: number;
  scale: ColumnChartProps["valueScale"];
  captioned: boolean;
  legend: boolean;
  width: number;
  locale: string;
  height: number;
  /** 右侧留白(组合图给副轴刻度)。 */
  padRight?: number;
  /** 固定数值轴范围(柱从 0 起画:范围总包含 0)。 */
  valueDomain?: readonly [number, number];
  formatTick?: (value: number) => string;
}

/** 柱图布局(组合图共用):左轴含 0 线,负值在 0 线以下。 */
export function columnLayout(input: ColumnLayoutInput): ColumnLayout {
  const axis = valueAxis(input.max, input.scale ?? "number", input.locale, input.min, { domain: zeroBasedDomain(input.valueDomain), formatTick: input.formatTick });
  const left = valueAxisPad(axis);
  const right = Math.max(left, input.width - (input.padRight ?? PAD.right));
  const { top, legendY } = plotTop(PAD.top, input.captioned, input.legend);
  const bottom = Math.max(top, input.height - PAD.bottom);
  const bands = bandLayout(input.categories, left, right, BAND);
  return { axis, left, right, top, bottom, legendY, bands, y: linearScale([axis.min, axis.max], [bottom, top]) };
}

/** 一段柱的像素矩形(从 `start` 到 `end`,负值段在 0 线以下)。 */
export function segmentRect(segment: Pick<StackSegment, "start" | "end">, band: Band, y: (value: number) => number): { x: number; y: number; width: number; height: number } {
  const a = y(segment.start);
  const b = y(segment.end);
  return { x: band.start, y: Math.min(a, b), width: Math.max(0, band.size), height: Math.abs(a - b) };
}

export interface ColumnProps {
  segment: StackSegment;
  band: Band;
  layout: ColumnLayout;
  /** 堆叠时热区只盖本段;否则盖整列(柱很矮时也能命中)。 */
  stacked: boolean;
  fill: string;
  incomplete: boolean;
  opacity: number;
  active: boolean;
  handlers: ChartMarkHandlers;
}

/** 单段柱;memo:换高亮时只有调暗状态变了的柱重画。 */
export const Column = memo(function Column({ segment, band, layout, stacked, fill, incomplete, opacity, active, handlers }: ColumnProps) {
  const rect = segmentRect(segment, band, layout.y);
  const { point } = segment;
  const hit = stacked ? { y: rect.y, height: rect.height } : { y: layout.top, height: Math.max(0, layout.bottom - layout.top) };
  return (
    <g opacity={opacity} data-active={active || undefined} data-incomplete={incomplete || undefined}>
      <rect
        data-part="chart-hit"
        data-mark-index={segment.order}
        data-point-label={point.label}
        data-point-series={point.series}
        data-point-value={point.value === null ? "" : String(point.value)}
        x={band.slotStart}
        {...hit}
        width={Math.max(0, band.slotSize)}
        fill="transparent"
        {...handlers}
      />
      <rect
        {...rect}
        rx={stacked ? 0 : 3}
        fill={fill}
        {...(incomplete ? { fillOpacity: INCOMPLETE_FILL_OPACITY, stroke: fill, strokeDasharray: INCOMPLETE_DASH } : {})}
        pointerEvents="none"
      />
    </g>
  );
});

/** 柱图的参考线坐标系:数值沿 y,分类取柱槽中心。 */
export function columnReferenceFrame(layout: ColumnLayout, labels: readonly string[]): ReferenceFrame {
  return {
    orientation: "vertical",
    valueAt: layout.y,
    categoryAt: (label) => layout.bands[labels.indexOf(label)]?.center,
    left: layout.left,
    right: layout.right,
    top: layout.top,
    bottom: layout.bottom,
  };
}

function useColumnGeometry(props: ColumnChartProps, shell: ChartShell, height: number) {
  const { data, stacked = false, ramp, valueScale, unitLabel, incompleteFrom, references, valueDomain, formatTick } = props;
  const { width, locale, primary, color, palette, labels } = shell;
  const stacks = useMemo(() => categoryStacks(data, stacked), [data, stacked]);
  const incomplete = useMemo(() => incompleteIndex(stacks.categories.map((category) => category.label), incompleteFrom), [stacks, incompleteFrom]);
  const fillOptions = useMemo<SegmentFillOptions>(() => ({ stacked, ramp, primary, color, palette, fallback: "primary" }), [stacked, ramp, primary, color, palette]);
  const fills = useMemo(() => segmentFills(stacks, fillOptions), [stacks, fillOptions]);
  const legend = useMemo(() => legendItems(stacks, fillOptions, incomplete >= 0 ? labels.incomplete : null), [stacks, fillOptions, incomplete, labels]);
  const layout = useMemo(() => {
    const refs = referenceValues(references);
    const extent = { min: Math.min(stacks.min, ...refs), max: Math.max(stacks.max, ...refs) };
    const captioned = Boolean(unitLabel);
    return columnLayout({ categories: stacks.categories.length, ...extent, scale: valueScale, valueDomain, formatTick, captioned, legend: legend.length > 0, width, locale, height });
  }, [stacks, references, valueScale, valueDomain, formatTick, unitLabel, legend, width, locale, height]);
  return { stacks, incomplete, fills, legend, layout, stacked };
}

/**
 * 柱状图(纵向):每个分类一根柱,轴含 0 线,负值柱画在 0 线以下并进读屏摘要。
 * `series` 不堆叠时只给柱按类别取色;`stacked` 时同 `label` 的点叠成一根柱(提示框带合计);
 * `ramp` 按值取顺序 / 发散色阶,或按分类先后取顺序色阶(`ordinal`);`incompleteFrom` 起的分类画浅色虚线框并在图例 / 提示框标注「未完成期」。
 * `references` 画参考线(数值水平 / 分类竖直,进读屏摘要);`valueDomain` 固定数值轴范围(总含 0),`formatTick` 定刻度文字。
 * 悬停 / 点按整列(堆叠时为单段)是热区,其余柱调暗;聚焦后 ←/→ 逐柱(逐段)查看。
 */
export const ColumnChart = memo(function ColumnChart(props: ColumnChartProps) {
  const height = props.height ?? CHART_HEIGHT;
  const shell = useChartShell(props);
  const { stacks, incomplete, fills, legend, layout, stacked } = useColumnGeometry(props, shell, height);
  const labels = useMemo(() => stacks.categories.map((category) => category.label), [stacks]);
  const centers = useMemo(() => layout.bands.map((band) => band.center), [layout]);
  const anchorOf = useCallback(
    (order: number): Point2D | null => {
      const segment = stacks.segments[order];
      const band = segment ? layout.bands[segment.category] : undefined;
      if (!segment || !band) return null;
      const rect = segmentRect(segment, band, layout.y);
      return { x: band.center, y: rect.y + rect.height / 2 };
    },
    [stacks, layout],
  );
  const model = useStackModel(stacks, shell, { unitLabel: props.unitLabel, stacked, incomplete }, anchorOf);
  const handlers = useMarkHandlers(shell.tip, model);
  const { activeIndex } = shell.tip;
  const frame = useMemo(() => columnReferenceFrame(layout, labels), [layout, labels]);
  return (
    <ChartSurface
      shell={shell}
      kind="column"
      height={height}
      empty={stacks.segments.length === 0}
      summary={stackSummary(stacks, shell, incomplete, props.references)}
      model={model}
      aria-label={props["aria-label"]}
      unitLabel={props.unitLabel}
      motion={props.motion}
      testId={props.testId}
      className={props.className}
    >
      <AxisY axis={layout.axis} y={layout.y} left={layout.left} right={layout.right} />
      <AxisX labels={labels} centers={centers} left={layout.left} right={layout.right} y={height - 10} tick={props.categoryTick} />
      {legend.length > 0 ? <ChartLegendRow items={legend} x={layout.left} width={layout.right - layout.left} y={layout.legendY} moreLabel={shell.labels.legendMore} testId={props.testId} /> : null}
      {stacks.segments.map((segment) => {
        const band = layout.bands[segment.category];
        if (!band) return null;
        return (
          <Column
            key={`${segment.order}-${segment.series}-${segment.point.label}`}
            segment={segment}
            band={band}
            layout={layout}
            stacked={stacked}
            fill={fills[segment.order] ?? shell.primary}
            incomplete={incomplete >= 0 && segment.category >= incomplete}
            opacity={dimOpacity(activeIndex, segment.order)}
            active={activeIndex === segment.order}
            handlers={handlers}
          />
        );
      })}
      <ReferenceLines references={props.references} frame={frame} />
    </ChartSurface>
  );
});

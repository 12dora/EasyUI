"use client";

import { memo, useCallback, useMemo } from "react";

import { CHART_HEIGHT, CHART_TOKENS } from "../chart-theme";
import { formatNumber } from "../format";
import { AxisX, AxisY, axisFromTicks, valueAxis, valueAxisPad, type ValueAxis } from "./axis";
import { ChartSurface, chartSummary, dimOpacity, incompleteSummary, pointTooltip, seriesRangeSummary, useChartShell, type ChartShell } from "./chart-shell";
import { Column, columnLayout, type ColumnLayout } from "./column-chart";
import { lineValue, linearScale, niceTicks, seriesColor, type Point2D } from "./geometry";
import { useMarkHandlers, type ChartInteractionModel } from "./interaction";
import { ChartLegendRow, incompleteLegendItem, type ChartLegendItem } from "./legend";
import { LineMarks } from "./line-marks";
import { alignedTicks, categoryStacks, incompleteIndex, restingDots, type CategoryStacks } from "./series-geometry";
import type { ChartTooltipContent } from "./tooltip";
import type { ComboChartProps, ComboLineSeries } from "./types";

interface ComboGeometry {
  stacks: CategoryStacks;
  /** 每个分类的折线值(按 `label` 对上;缺失为 null)。 */
  lineValues: (number | null)[];
  layout: ColumnLayout;
  secondary: ValueAxis;
  y2: (value: number) => number;
  linePoints: (Point2D | null)[];
}

function lineValuesOf(labels: readonly string[], line: ComboLineSeries): (number | null)[] {
  const map = new Map<string, number | null>();
  for (const point of line.data) map.set(point.label, lineValue(point));
  return labels.map((label) => map.get(label) ?? null);
}

/**
 * 副轴:有 `line.valueDomain` 时按折线规则(可不含 0,数据超出才延伸),不做网格对齐;
 * 否则含 0 并与主轴网格对齐(对不齐时退回自己的刻度)。
 */
function secondaryAxis(primary: ValueAxis, values: readonly (number | null)[], line: ComboLineSeries, locale: string): ValueAxis {
  const finite = values.flatMap((value) => (value === null ? [] : [value]));
  const scale = line.valueScale ?? "number";
  const { valueDomain, formatTick } = line;
  if (valueDomain) {
    const max = finite.length > 0 ? Math.max(...finite) : valueDomain[1];
    const min = finite.length > 0 ? Math.min(...finite) : valueDomain[0];
    return valueAxis(max, scale, locale, min, { domain: valueDomain, formatTick });
  }
  const min = Math.min(0, ...finite);
  const max = Math.max(0, ...finite);
  const integer = scale === "integer";
  const nice = alignedTicks(primary, min, max, integer) ?? niceTicks(max, { integer, min });
  return axisFromTicks(nice, scale, locale, formatTick);
}

interface GeometryInput {
  data: ComboChartProps["data"];
  line: ComboLineSeries;
  valueScale: ComboChartProps["valueScale"];
  valueDomain: ComboChartProps["valueDomain"];
  formatTick: ComboChartProps["formatTick"];
  captioned: boolean;
  width: number;
  locale: string;
  height: number;
}

function comboGeometry({ data, line, valueScale, valueDomain, formatTick, captioned, width, locale, height }: GeometryInput): ComboGeometry {
  const stacks = categoryStacks(data, false);
  const labels = stacks.categories.map((category) => category.label);
  const lineValues = lineValuesOf(labels, line);
  const base = { categories: labels.length, min: stacks.min, max: stacks.max, scale: valueScale, valueDomain, formatTick, captioned, legend: true, width, locale, height };
  const probe = columnLayout(base);
  const secondary = secondaryAxis(probe.axis, lineValues, line, locale);
  const layout = columnLayout({ ...base, padRight: valueAxisPad(secondary) });
  const y2 = linearScale([secondary.min, secondary.max], [layout.bottom, layout.top]);
  const linePoints = lineValues.map((value, index) => {
    const band = layout.bands[index];
    return value === null || !band ? null : { x: band.center, y: y2(value) };
  });
  return { stacks, lineValues, layout, secondary, y2, linePoints };
}

function lineFormatter(line: ComboLineSeries, locale: string): (value: number) => string {
  return line.formatValue ?? ((value: number) => formatNumber(value, { locale }));
}

interface ComboModelInput {
  props: ComboChartProps;
  shell: ChartShell;
  geometry: ComboGeometry;
  incomplete: number;
}

/** 第 i 个分类的提示框:分类 · 柱序列 · 柱值,次要行是折线序列与值。 */
function comboTooltip({ props, shell, geometry, incomplete }: ComboModelInput, index: number): ChartTooltipContent | null {
  const segment = geometry.stacks.segments[index];
  if (!segment) return null;
  const { line } = props;
  const lineValueAt = geometry.lineValues[index];
  const lineText = lineValueAt === null || lineValueAt === undefined ? null : [line.label, lineFormatter(line, shell.locale)(lineValueAt), line.unitLabel].filter(Boolean).join(" ");
  const point = { ...segment.point, series: props.seriesLabel };
  return pointTooltip(point, segment.value, shell, props.unitLabel, { incomplete: incomplete >= 0 && index >= incomplete, detail: lineText ?? undefined });
}

function useComboModel(input: ComboModelInput): ChartInteractionModel {
  const { props, shell, geometry, incomplete } = input;
  const anchorOf = useCallback(
    (index: number): Point2D | null => {
      const band = geometry.layout.bands[index];
      const segment = geometry.stacks.segments[index];
      if (!band || !segment) return null;
      const { y } = geometry.layout;
      return { x: band.center, y: (y(segment.start) + y(segment.end)) / 2 };
    },
    [geometry],
  );
  return useMemo(
    () => ({
      count: geometry.stacks.segments.length,
      contentOf: (index) => comboTooltip({ props, shell, geometry, incomplete }, index),
      anchorOf,
    }),
    [props, shell, geometry, incomplete, anchorOf],
  );
}

function comboSummary({ props, shell, geometry, incomplete }: ComboModelInput): string | null {
  const labels = geometry.stacks.categories.map((category) => category.label);
  const items = geometry.stacks.categories.map((category) => ({ label: category.label, value: category.total }));
  const lineItems = labels.map((label, index) => ({ label, value: geometry.lineValues[index] ?? null }));
  const lineRange = seriesRangeSummary(props.line.label, lineItems, lineFormatter(props.line, shell.locale), shell);
  return chartSummary(items, shell, [lineRange, incompleteSummary(labels, incomplete, shell)]);
}

function comboLegend(series: readonly [ChartLegendItem, ChartLegendItem], incompleteLabel: string | null): ChartLegendItem[] {
  const items: ChartLegendItem[] = [...series];
  if (incompleteLabel) items.push(incompleteLegendItem(incompleteLabel));
  return items;
}

interface LineDotsProps {
  points: readonly (Point2D | null)[];
  /** 相邻分类的像素间距:够宽时每点常驻圆点,更密时只画孤点与高亮点(`restingDots`)。 */
  spacing: number;
  activeIndex: number | null;
  color: string;
  incomplete: number;
}

/** 折线圆点样式:高亮放大、底色描边;未完成期且非高亮 → 空心。 */
function lineDotStyle(on: boolean, incomplete: boolean, color: string): { r: number; fill: string; stroke: string; strokeWidth: number } {
  const surface = CHART_TOKENS.tooltip.background;
  if (on) return { r: 5, fill: color, stroke: surface, strokeWidth: 2 };
  return { r: 3, fill: incomplete ? surface : color, stroke: color, strokeWidth: 1.5 };
}

function LineDots({ points, spacing, activeIndex, color, incomplete }: LineDotsProps) {
  const resting = useMemo(() => restingDots(points, spacing), [points, spacing]);
  return (
    <g data-part="chart-line-dots" pointerEvents="none">
      {points.map((at, index) => {
        const on = activeIndex === index;
        if (!at || !(on || resting.has(index))) return null;
        return <circle key={index} cx={at.x} cy={at.y} {...lineDotStyle(on, incomplete >= 0 && index >= incomplete, color)} />;
      })}
    </g>
  );
}

/** 过渡键要同时认柱与折线的数据:任一变了都淡入淡出、清掉提示框。 */
function useComboShell(props: ComboChartProps): ChartShell {
  const keyData = useMemo(() => [...props.data, ...props.line.data.map((point) => ({ ...point, series: `\u0000${point.series ?? ""}` }))], [props.data, props.line.data]);
  return useChartShell({ ...props, data: keyData });
}

/**
 * 柱线组合图:柱(`data`,左轴,单位标注在左上)+ 折线(`line`,右侧副轴,单位标注在右上)。
 * 主轴同柱图规则(`valueDomain` 总含 0,`formatTick` 定刻度文字);副轴缺省与主轴网格对齐,
 * `line.valueDomain` 给了则按折线规则(可不含 0)、不对齐网格;两轴缺省都含 0 线,负值真实绘制。提示框给出分类、柱值与折线值,读屏摘要报两个序列的最高 / 最低。
 * 每个分类整列是热区;聚焦后 ←/→ 逐分类查看。`incompleteFrom` 起柱变浅、折线变虚线。
 * 分类密集(间距 < `DOT_MIN_SPACING`)时折线不画常驻圆点,只有高亮分类出圆点;分类轴按宽度抽样,`categoryTick` 自定刻度文字。
 */
export const ComboChart = memo(function ComboChart(props: ComboChartProps) {
  const height = props.height ?? CHART_HEIGHT;
  const shell = useComboShell(props);
  const lineColor = props.line.color ?? seriesColor(shell.strongPalette, 1);
  const labels = useMemo(() => props.data.map((point) => point.label), [props.data]);
  const incomplete = incompleteIndex(labels, props.incompleteFrom);
  const { seriesLabel, line, data, valueScale, valueDomain, formatTick, unitLabel } = props;
  const { primary, width, locale } = shell;
  const incompleteLabel = incomplete >= 0 ? shell.labels.incomplete : null;
  const legend = useMemo(
    () => comboLegend([{ label: seriesLabel, color: primary, mark: "square" }, { label: line.label, color: lineColor, mark: "line" }], incompleteLabel),
    [seriesLabel, primary, line.label, lineColor, incompleteLabel],
  );
  const captioned = Boolean(unitLabel || line.unitLabel);
  const geometry = useMemo(
    () => comboGeometry({ data, line, valueScale, valueDomain, formatTick, captioned, width, locale, height }),
    [data, line, valueScale, valueDomain, formatTick, captioned, width, locale, height],
  );
  const model = useComboModel({ props, shell, geometry, incomplete });
  const handlers = useMarkHandlers(shell.tip, model);
  const { activeIndex } = shell.tip;
  const { layout } = geometry;
  const centers = useMemo(() => layout.bands.map((band) => band.center), [layout]);
  return (
    <ChartSurface
      shell={shell}
      kind="combo"
      height={height}
      empty={geometry.stacks.segments.length === 0}
      summary={comboSummary({ props, shell, geometry, incomplete })}
      model={model}
      aria-label={props["aria-label"] ?? shell.labels.combo}
      unitLabel={props.line.unitLabel}
      startUnitLabel={props.unitLabel}
      motion={props.motion}
      testId={props.testId}
      className={props.className}
    >
      <AxisY axis={layout.axis} y={layout.y} left={layout.left} right={layout.right} />
      <AxisY axis={geometry.secondary} y={geometry.y2} left={layout.left} right={layout.right} side="end" />
      <AxisX labels={labels} centers={centers} left={layout.left} right={layout.right} y={height - 10} tick={props.categoryTick} />
      <ChartLegendRow items={legend} x={layout.left} width={layout.right - layout.left} y={layout.legendY} moreLabel={shell.labels.legendMore} testId={props.testId} />
      {geometry.stacks.segments.map((segment) => {
        const band = layout.bands[segment.category];
        if (!band) return null;
        return (
          <Column
            key={`${segment.order}-${segment.point.label}`}
            segment={segment}
            band={band}
            layout={layout}
            stacked={false}
            fill={shell.primary}
            incomplete={incomplete >= 0 && segment.category >= incomplete}
            opacity={dimOpacity(activeIndex, segment.order)}
            active={activeIndex === segment.order}
            handlers={handlers}
          />
        );
      })}
      <LineMarks points={geometry.linePoints} connectNulls={false} color={lineColor} area={false} baseline={geometry.y2(0)} incomplete={incomplete} />
      <LineDots points={geometry.linePoints} spacing={layout.bands[0]?.slotSize ?? 0} activeIndex={activeIndex} color={lineColor} incomplete={incomplete} />
    </ChartSurface>
  );
});

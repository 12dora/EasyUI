"use client";

import { memo, useEffect, useMemo, type PointerEvent as ReactPointerEvent } from "react";

import { CHART_HEIGHT, CHART_TOKENS } from "../chart-theme";
import { AxisX, AxisY, valueAxis, valueAxisPad, type ValueAxis } from "./axis";
import { ChartSurface, chartSummary, incompleteSummary, plotTop, pointTooltip, useChartShell, type ChartShell } from "./chart-shell";
import { linearScale, nearestIndexByX, seriesColor, type Point2D } from "./geometry";
import { pointerSource, type ChartInteractionModel } from "./interaction";
import { ChartLegendRow, incompleteLegendItem, type ChartLegendItem } from "./legend";
import { LineMarks } from "./line-marks";
import { categoryTooltip, lineSeries, multiSeriesSummary, type LineSeries, type LineSeriesModel } from "./line-series";
import { ReferenceLines, referenceSummaries, referenceValues, type ReferenceFrame } from "./reference-lines";
import { incompleteIndex, restingDots } from "./series-geometry";
import type { ChartTooltipContent } from "./tooltip";
import type { ChartPoint, LineChartProps } from "./types";

const PAD = { right: 12, top: 12, bottom: 28 } as const;

// 库以源码发布,由宿主打包器把 `process.env.NODE_ENV` 内联成字面量;本仓库不带 Node 类型,只声明用到的那一点。
declare const process: { readonly env: { readonly NODE_ENV?: string } };

/** 开发环境:多序列折线里没写 `series` 的点被丢弃时提示一次(每次数据变化),生产不提示。 */
function useWarnDropped(dropped: number): void {
  useEffect(() => {
    if (dropped > 0 && process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console -- 开发期数据形状提示
      console.warn(`[LineChart] 多序列折线里有 ${dropped} 个点没写 series,已忽略;每个点都要带序列名。`);
    }
  }, [dropped]);
}

interface LineLayout {
  axis: ValueAxis;
  left: number;
  right: number;
  top: number;
  bottom: number;
  legendY: number;
  /** 0 线的 y(面积的底)。 */
  baseline: number;
  step: number;
  xs: number[];
  /** 各序列每个分类的像素位置(与 `model.series` 对齐);缺失值为 null。 */
  points: (Point2D | null)[][];
  /** 各分类的吸附 / 提示框锚点:最高的有值点;整列缺失为 null。 */
  anchors: (Point2D | null)[];
  y: (value: number) => number;
}

interface LayoutInput {
  model: LineSeriesModel;
  /** 数值参考线(轴要包住它们)。 */
  referenceValues: readonly number[];
  axisProps: Pick<LineChartProps, "valueScale" | "valueDomain" | "formatTick">;
  captioned: boolean;
  legend: boolean;
  width: number;
  locale: string;
  height: number;
}

/** 数值轴:无 `valueDomain` 时含 0;有时按数据与参考线的真实范围判断是否需要延伸(可不含 0)。 */
function lineAxis(values: readonly (number | null)[], input: LayoutInput): ValueAxis {
  const { valueScale, valueDomain, formatTick } = input.axisProps;
  const finite = [...values.flatMap((value) => (value === null ? [] : [value])), ...input.referenceValues];
  const span = valueDomain ? finite : [0, ...finite];
  const rawMax = span.length > 0 ? Math.max(...span) : (valueDomain?.[1] ?? 0);
  const rawMin = span.length > 0 ? Math.min(...span) : (valueDomain?.[0] ?? 0);
  return valueAxis(rawMax, valueScale ?? "number", input.locale, rawMin, { domain: valueDomain, formatTick });
}

/** 每个分类取最高(y 最小)的有值点。 */
function columnAnchors(points: readonly (Point2D | null)[][], count: number): (Point2D | null)[] {
  return Array.from({ length: count }, (_, index) =>
    points.reduce<Point2D | null>((best, line) => {
      const at = line[index] ?? null;
      return at && (!best || at.y < best.y) ? at : best;
    }, null),
  );
}

function lineLayout(input: LayoutInput): LineLayout {
  const { model, captioned, legend, width, height } = input;
  const count = model.labels.length;
  const axis = lineAxis(model.series.flatMap((line) => line.values), input);
  const left = valueAxisPad(axis);
  const right = Math.max(left, width - PAD.right);
  const { top, legendY } = plotTop(PAD.top, captioned, legend);
  const bottom = Math.max(top, height - PAD.bottom);
  const plotWidth = right - left;
  const step = count <= 1 ? plotWidth : plotWidth / (count - 1);
  const xs = model.labels.map((_, index) => (count === 1 ? left + plotWidth / 2 : left + index * step));
  const y = linearScale([axis.min, axis.max], [bottom, top]);
  const points = model.series.map((line) => line.values.map((value, index) => (value === null ? null : { x: xs[index] ?? left, y: y(value) })));
  // 面积的底:0 线;轴不含 0(固定范围的比率 / 分数轴)时取最近的轴沿。
  const baseline = y(Math.min(Math.max(0, axis.min), axis.max));
  return { axis, left, right, top, bottom, legendY, baseline, step, xs, points, anchors: columnAnchors(points, count), y };
}

/** 折线的参考线坐标系:数值沿 y,分类取各点的 x。 */
function lineReferenceFrame(layout: LineLayout, labels: readonly string[]): ReferenceFrame {
  return {
    orientation: "vertical",
    valueAt: layout.y,
    categoryAt: (label) => layout.xs[labels.indexOf(label)],
    left: layout.left,
    right: layout.right,
    top: layout.top,
    bottom: layout.bottom,
  };
}

interface DotProps {
  point: ChartPoint;
  /** 多序列时的序列名(`data-point-series`);单序列不写。 */
  series?: string;
  index: number;
  at: Point2D | null;
  on: boolean;
  /** 常驻圆点(稀疏序列 / 孤点);否则只在高亮时画。 */
  resting: boolean;
  color: string;
  /** 未完成期的点画成空心。 */
  incomplete: boolean;
}

/** 点的样式:高亮放大加描边;未完成期且非高亮 → 空心。 */
function dotStyle(on: boolean, incomplete: boolean, color: string): { r: number; fill: string; stroke: string; strokeWidth: number } {
  const surface = CHART_TOKENS.tooltip.background;
  if (on) return { r: 5, fill: color, stroke: surface, strokeWidth: 2 };
  if (incomplete) return { r: 3, fill: surface, stroke: color, strokeWidth: 1.5 };
  return { r: 3, fill: color, stroke: "none", strokeWidth: 0 };
}

/** 每个数据点一个 `data-point-*` 组;圆点只在常驻或高亮时画。 */
export const Dot = memo(function Dot({ point, series, index, at, on, resting, color, incomplete }: DotProps) {
  return (
    <g
      data-mark-index={index}
      data-point-label={point.label}
      data-point-series={series}
      data-point-value={point.value === null ? "" : String(point.value)}
      data-active={on || undefined}
      data-incomplete={incomplete || undefined}
      pointerEvents="none"
    >
      {at && (on || resting) ? <circle cx={at.x} cy={at.y} {...dotStyle(on, incomplete, color)} /> : null}
    </g>
  );
});

interface LineDotsProps {
  line: LineSeries;
  /** 该序列每个分类的像素位置。 */
  at: readonly (Point2D | null)[];
  step: number;
  /** 多序列:组与点都标上序列名。 */
  multi: boolean;
  activeIndex: number | null;
  connectNulls: boolean;
  color: string;
  incomplete: number;
}

/** 全部数据点:稀疏时每点常驻圆点,密集时只有孤点与高亮点画圆点(见 `restingDots`)。 */
function LineDots({ line, at, step, multi, activeIndex, connectNulls, color, incomplete }: LineDotsProps) {
  const resting = useMemo(() => restingDots(at, step, connectNulls), [at, step, connectNulls]);
  const series = multi ? line.name : undefined;
  return (
    <g pointerEvents="none" data-series={series}>
      {line.points.map((point, index) =>
        point ? (
          <Dot
            key={`${index}-${point.label}`}
            point={point}
            series={series}
            index={index}
            at={at[index] ?? null}
            on={activeIndex === index}
            resting={resting.has(index)}
            color={color}
            incomplete={incomplete >= 0 && index >= incomplete}
          />
        ) : null,
      )}
    </g>
  );
}

function Cursor({ layout, activeIndex }: { layout: LineLayout; activeIndex: number | null }) {
  const active = activeIndex === null ? null : layout.anchors[activeIndex];
  if (!active) return null;
  return <line data-part="chart-cursor" x1={active.x} x2={active.x} y1={layout.top} y2={layout.bottom} stroke={CHART_TOKENS.grid} strokeWidth={1} pointerEvents="none" />;
}

interface LineModelInput {
  model: LineSeriesModel;
  shell: ChartShell;
  layout: LineLayout;
  colors: readonly string[];
  unitLabel?: string;
  incomplete: number;
}

/** 第 `index` 个分类的提示框:单序列同单指标折线;多序列列出各序列的值。 */
function lineTooltip(input: LineModelInput, index: number): ChartTooltipContent | null {
  const { model, shell, unitLabel } = input;
  const incomplete = input.incomplete >= 0 && index >= input.incomplete;
  if (model.multi) return categoryTooltip({ model, shell, colors: input.colors, unitLabel, incomplete }, index);
  const line = model.series[0];
  const point = line?.points[index];
  const value = line?.values[index] ?? null;
  return point && value !== null ? pointTooltip(point, value, shell, unitLabel, { incomplete }) : null;
}

function useLineModel(input: LineModelInput): ChartInteractionModel {
  const { model, shell, layout, colors, unitLabel, incomplete } = input;
  return useMemo(
    () => ({
      count: model.labels.length,
      contentOf: (index) => lineTooltip({ model, shell, layout, colors, unitLabel, incomplete }, index),
      anchorOf: (index) => layout.anchors[index] ?? null,
    }),
    [model, shell, layout, colors, unitLabel, incomplete],
  );
}

/** 整张 SVG 的吸附:按 x 找最近的有值点;移动和按下(触屏点按)都触发。 */
function useScrub(shell: ChartShell, layout: LineLayout, model: ChartInteractionModel) {
  const { show } = shell.tip;
  return useMemo(() => {
    const valued = layout.anchors.flatMap((point, index) => (point ? [index] : []));
    const xs = valued.map((index) => layout.xs[index] ?? 0);
    return (event: ReactPointerEvent<SVGSVGElement>): void => {
      const rect = event.currentTarget.getBoundingClientRect();
      const index = valued[nearestIndexByX(xs, event.clientX - rect.left)];
      const content = index === undefined ? null : model.contentOf(index);
      if (index !== undefined && content) show(event, content, index, pointerSource(event));
    };
  }, [layout, model, show]);
}

/** 图例:多序列逐条线段色块,有未完成期再追加虚线色块;单序列且无未完成期为空。 */
function lineLegend(model: LineSeriesModel, colors: readonly string[], incompleteLabel: string | null): ChartLegendItem[] {
  const items: ChartLegendItem[] = model.multi ? model.series.map((line, index) => ({ label: line.name, color: colors[index] ?? "currentColor", mark: "line" })) : [];
  if (incompleteLabel) items.push(incompleteLegendItem(incompleteLabel));
  return items;
}

/** 各序列线色:单序列 = 主色(`color` → 线条档第一色);多序列按序列顺序取线条档色板(不认 `color`,各线必须可区分)。 */
function lineColors(model: LineSeriesModel, shell: ChartShell): string[] {
  return model.multi ? model.series.map((_, index) => seriesColor(shell.strongPalette, index)) : [shell.strongPrimary];
}

/** 读屏摘要:单序列 = 项数 + 最高 / 最低;多序列 = 序列数 + 各序列最高 / 最低。未完成期、参考线分句拼在后面。 */
function lineSummary(props: LineChartProps, model: LineSeriesModel, shell: ChartShell, incomplete: number): string | null {
  const extras = [incompleteSummary(model.labels, incomplete, shell), ...referenceSummaries(props.references, shell.labels, shell.format)];
  if (model.multi) return multiSeriesSummary(model, shell, extras);
  const line = model.series[0];
  return chartSummary(model.labels.map((label, index) => ({ label, value: line?.values[index] ?? null })), shell, extras);
}

interface SeriesMarksProps {
  model: LineSeriesModel;
  layout: LineLayout;
  colors: readonly string[];
  areaColor: string;
  area: boolean;
  connectNulls: boolean;
  activeIndex: number | null;
  incomplete: number;
}

/** 各序列的折线与数据点:先画全部线,再画全部点(点总在线上方)。单序列只有面积 / 线 / 点各一组,与单指标折线相同。 */
function SeriesMarks({ model, layout, colors, areaColor, area, connectNulls, activeIndex, incomplete }: SeriesMarksProps) {
  return (
    <>
      {model.series.map((line, index) => (
        <LineMarks
          key={`line-${index}-${line.name}`}
          series={model.multi ? line.name : undefined}
          points={layout.points[index] ?? []}
          connectNulls={connectNulls}
          color={colors[index] ?? "currentColor"}
          areaColor={areaColor}
          area={area && !model.multi}
          baseline={layout.baseline}
          incomplete={incomplete}
        />
      ))}
      {model.series.map((line, index) => (
        <LineDots
          key={`dots-${index}-${line.name}`}
          line={line}
          at={layout.points[index] ?? []}
          step={layout.step}
          multi={model.multi}
          activeIndex={activeIndex}
          connectNulls={connectNulls}
          color={colors[index] ?? "currentColor"}
          incomplete={incomplete}
        />
      ))}
    </>
  );
}

/**
 * 折线图:轴含 0 线(负值画在 0 线以下并进读屏摘要);`value: null` 断开(`connectNulls` 时跨过去),孤立点画成圆点。
 * `data` 有两个及以上 `series` 时每序列一条线(共用分类轴、线条档色板依次取色、上方图例),提示框列出该分类上各序列的值,
 * 读屏摘要逐序列报最高 / 最低;单序列与单指标折线完全相同。
 * 点间距 ≥ `DOT_MIN_SPACING` 时每点画常驻圆点;更密(日序列)只画线,悬停 / 聚焦的点才出圆点。分类轴按宽度抽样,`categoryTick` 自定刻度文字。
 * `area` 画成面积图(仅单序列);`incompleteFrom` 起(含)的未完成期画虚线、空心点,图例与提示框标注「未完成期」。
 * 悬停 / 触屏按下按 x 吸附最近的分类(`touch-action: pan-y`,横向拖动查看、纵向仍滚页面),
 * 聚焦后 ←/→ 逐分类查看。`references` 画参考线(数值水平 / 分类竖直,进读屏摘要);`valueDomain` 固定数值轴范围
 * (比率 `[0, 100]`、分数 `[60, 100]`,可不含 0),`formatTick` 定刻度文字。
 */
export const LineChart = memo(function LineChart(props: LineChartProps) {
  const height = props.height ?? CHART_HEIGHT;
  const shell = useChartShell(props);
  const { data, valueScale, unitLabel, incompleteFrom, references, valueDomain, formatTick } = props;
  const { width, locale } = shell;
  const model = useMemo(() => lineSeries(data), [data]);
  useWarnDropped(model.dropped);
  const colors = useMemo(() => lineColors(model, shell), [model, shell]);
  const refValues = useMemo(() => referenceValues(references), [references]);
  const incomplete = incompleteIndex(model.labels, incompleteFrom);
  const incompleteLabel = incomplete >= 0 ? shell.labels.incomplete : null;
  const legend = useMemo(() => lineLegend(model, colors, incompleteLabel), [model, colors, incompleteLabel]);
  const layout = useMemo(
    () => lineLayout({ model, referenceValues: refValues, axisProps: { valueScale, valueDomain, formatTick }, captioned: Boolean(unitLabel), legend: legend.length > 0, width, locale, height }),
    [model, refValues, valueScale, valueDomain, formatTick, unitLabel, legend, width, locale, height],
  );
  const frame = useMemo(() => lineReferenceFrame(layout, model.labels), [layout, model]);
  const interaction = useLineModel({ model, shell, layout, colors, unitLabel, incomplete });
  const onScrub = useScrub(shell, layout, interaction);
  const { activeIndex } = shell.tip;
  return (
    <ChartSurface
      shell={shell}
      kind="line"
      height={height}
      empty={layout.anchors.every((point) => point === null)}
      summary={lineSummary(props, model, shell, incomplete)}
      model={interaction}
      aria-label={props["aria-label"]}
      unitLabel={unitLabel}
      motion={props.motion}
      testId={props.testId}
      className={props.className}
      onScrub={onScrub}
    >
      <AxisY axis={layout.axis} y={layout.y} left={layout.left} right={layout.right} />
      <AxisX labels={model.labels} centers={layout.xs} left={layout.left} right={layout.right} y={height - 10} tick={props.categoryTick} />
      {legend.length > 0 ? <ChartLegendRow items={legend} x={layout.left} width={layout.right - layout.left} y={layout.legendY} moreLabel={shell.labels.legendMore} testId={props.testId} /> : null}
      <ReferenceLines references={references} frame={frame} />
      <Cursor layout={layout} activeIndex={activeIndex} />
      <SeriesMarks
        model={model}
        layout={layout}
        colors={colors}
        areaColor={shell.primary}
        area={props.area ?? false}
        connectNulls={props.connectNulls ?? false}
        activeIndex={activeIndex}
        incomplete={incomplete}
      />
    </ChartSurface>
  );
});

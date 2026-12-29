"use client";

import { memo, useCallback, useMemo } from "react";

import { CHART_TOKENS } from "../chart-theme";
import { zeroBasedDomain } from "./axis";
import { ChartSurface, dimOpacity, plotTop, useChartShell } from "./chart-shell";
import { legendItems, segmentFills, type SegmentFillOptions } from "./fills";
import { AXIS_FONT, barChartHeight, barPadLeft, fitLabel, linearScale, type Point2D } from "./geometry";
import { useMarkHandlers, type ChartMarkHandlers } from "./interaction";
import { ChartLegendRow } from "./legend";
import { ReferenceLines, referenceValues, type ReferenceFrame } from "./reference-lines";
import { categoryStacks, type CategoryStack, type StackSegment } from "./series-geometry";
import { stackSummary, useStackModel } from "./stack-model";
import type { BarChartProps } from "./types";

const PAD = { right: 16, top: 8, bottom: 8 } as const;
/** 行高夹在表格行尺度(18–28px);行少时条保持细、整体居中;行多到 18px 也放不下时图区在容器内纵向滚动。 */
const ROW = { min: 18, max: 28 } as const;
/** 条厚占行高的比例。 */
const BAR_RATIO = 0.64;

interface BarLayout {
  left: number;
  right: number;
  rowHeight: number;
  /** 第一行的顶边。 */
  offset: number;
  legendY: number;
  /** SVG 实际高度:≥ 容器高度;大于时图区滚动,绝不画到容器外。 */
  contentHeight: number;
  x: (value: number) => number;
  /** 有负值时 0 线的 x;全非负时为 null(0 线就是标签槽右缘)。 */
  zeroX: number | null;
}

interface BarLayoutInput {
  width: number;
  height: number;
  captioned: boolean;
  legend: boolean;
  min: number;
  max: number;
}

/**
 * 行高与总高出自同一条规则:行高 = clamp(图区高 / 行数, 18, 28),
 * 总高 = max(容器高, 上边距 + 行数 × 行高 + 下边距)。所以行少时居中、行多时滚动,不会溢出压住下方内容。
 * 数值方向:[min, max](含 0)映射到条轨,负值条从 0 线向左。
 */
function barLayout(labels: readonly string[], options: BarLayoutInput): BarLayout {
  const { width, height, min, max } = options;
  const count = labels.length;
  const { top, legendY } = plotTop(PAD.top, options.captioned, options.legend);
  const plotHeight = Math.max(0, height - top - PAD.bottom);
  const natural = count > 0 ? plotHeight / count : ROW.max;
  const rowHeight = Math.min(ROW.max, Math.max(ROW.min, natural));
  const rowsHeight = rowHeight * count;
  const left = barPadLeft(width, labels);
  const right = Math.max(left, width - PAD.right);
  const x = linearScale([min, max > min ? max : min + 1], [left, right]);
  return {
    left,
    right,
    rowHeight,
    offset: top + Math.max(0, (plotHeight - rowsHeight) / 2),
    legendY,
    contentHeight: Math.max(height, top + rowsHeight + PAD.bottom),
    x,
    zeroX: min < 0 ? x(0) : null,
  };
}

function barRect(segment: StackSegment, rowTop: number, layout: BarLayout): { x: number; y: number; width: number; height: number } {
  const barHeight = layout.rowHeight * BAR_RATIO;
  const a = layout.x(segment.start);
  const b = layout.x(segment.end);
  return { x: Math.min(a, b), y: rowTop + (layout.rowHeight - barHeight) / 2, width: Math.abs(a - b), height: barHeight };
}

interface BarRowProps {
  category: CategoryStack;
  layout: BarLayout;
  width: number;
  stacked: boolean;
  fills: readonly string[];
  activeIndex: number | null;
  handlers: ChartMarkHandlers;
}

/** 一段条:不堆叠时热区是整行(标签槽 + 条轨),堆叠时只盖本段。 */
function BarSegment({ segment, rowTop, layout, width, stacked, fill, activeIndex, handlers }: Omit<BarRowProps, "category" | "fills"> & { segment: StackSegment; rowTop: number; fill: string }) {
  const rect = barRect(segment, rowTop, layout);
  const { point } = segment;
  return (
    <g opacity={dimOpacity(activeIndex, segment.order)} data-active={activeIndex === segment.order || undefined}>
      <rect
        data-part="chart-hit"
        data-mark-index={segment.order}
        data-point-label={point.label}
        data-point-series={point.series}
        data-point-value={point.value === null ? "" : String(point.value)}
        x={stacked ? rect.x : 0}
        y={rowTop}
        width={stacked ? rect.width : width}
        height={layout.rowHeight}
        fill="transparent"
        {...handlers}
      />
      <rect {...rect} rx={stacked ? 0 : 3} fill={fill} pointerEvents="none" />
    </g>
  );
}

/** 一行(一个分类):标签 + 各段;memo:换高亮时 props 不变的行不重画。 */
const BarRow = memo(function BarRow({ category, layout, width, stacked, fills, activeIndex, handlers }: BarRowProps) {
  const rowTop = layout.offset + category.index * layout.rowHeight;
  const label = fitLabel(category.label, layout.left - 10, AXIS_FONT);
  return (
    <g data-part="chart-row">
      {label ? (
        <text data-axis-tick="y" x={layout.left - 8} y={rowTop + layout.rowHeight / 2} dominantBaseline="central" textAnchor="end" fill={CHART_TOKENS.axis} fontSize={AXIS_FONT} pointerEvents="none">
          {label}
        </text>
      ) : null}
      {category.segments.map((segment) => (
        <BarSegment
          key={`${segment.order}-${segment.series}`}
          segment={segment}
          rowTop={rowTop}
          layout={layout}
          width={width}
          stacked={stacked}
          fill={fills[segment.order] ?? "currentColor"}
          activeIndex={activeIndex}
          handlers={handlers}
        />
      ))}
    </g>
  );
});

/** 数值方向的范围:数据 + 数值参考线 + 固定范围(条从 0 起画,范围总含 0)。 */
function barExtent(stacks: { min: number; max: number }, props: Pick<BarChartProps, "references" | "valueDomain">): { min: number; max: number } {
  const domain = zeroBasedDomain(props.valueDomain) ?? [0, 0];
  const refs = referenceValues(props.references);
  return { min: Math.min(stacks.min, domain[0], ...refs), max: Math.max(stacks.max, domain[1], ...refs) };
}

/** 条图的参考线坐标系:数值沿 x,分类取行中心。 */
function barReferenceFrame(layout: BarLayout, labels: readonly string[]): ReferenceFrame {
  const bottom = layout.offset + labels.length * layout.rowHeight;
  return {
    orientation: "horizontal",
    valueAt: layout.x,
    categoryAt: (label) => {
      const index = labels.indexOf(label);
      return index < 0 ? undefined : layout.offset + (index + 0.5) * layout.rowHeight;
    },
    left: layout.left,
    right: layout.right,
    top: layout.offset,
    bottom,
  };
}

/** 某行里是否有当前高亮段:只把高亮相关的行传真实 `activeIndex`,其余行保持 props 不变不重画。 */
function rowActive(category: CategoryStack, activeIndex: number | null): number | null {
  if (activeIndex === null) return null;
  return category.segments.some((segment) => segment.order === activeIndex) ? activeIndex : -1;
}

/**
 * 横向条形图:排名 / 分布(国家、地区、客户 TOP N)。高度缺省 `barChartHeight(分类数)`(120–360),
 * 自己撑高,不要塞进 240px 的固定卡片;行多到每行 18px 也放不下时,图区在容器内纵向滚动。
 * 左侧标签槽按最长标签定宽(上限 30%、88–260px),长标签按宽度截断,悬停 / 点按 / 方向键看全名。每行按色板循环取色;给 `color` 则全部同色。
 * `references` 画参考线(数值竖直 / 分类横穿该行,进读屏摘要);`valueDomain` 固定数值方向范围(总含 0,条图没有刻度文字)。
 * 有负值时画出 0 线,负值条向左并进读屏摘要;`stacked` 同 `label` 的点叠成一行(提示框带合计);`ramp` 按值或按分类先后(`ordinal`)取色阶色。
 */
export const BarChart = memo(function BarChart(props: BarChartProps) {
  const { data, unitLabel, stacked = false, ramp } = props;
  const stacks = useMemo(() => categoryStacks(data, stacked), [data, stacked]);
  const height = props.height ?? barChartHeight(stacks.categories.length);
  const shell = useChartShell(props);
  const { width, palette, color, primary } = shell;
  const fillOptions = useMemo<SegmentFillOptions>(() => ({ stacked, ramp, primary, color, palette, fallback: "cycle" }), [stacked, ramp, primary, color, palette]);
  const fills = useMemo(() => segmentFills(stacks, fillOptions), [stacks, fillOptions]);
  const legend = useMemo(() => legendItems(stacks, fillOptions, null), [stacks, fillOptions]);
  const { references, valueDomain } = props;
  const layout = useMemo(
    () => barLayout(stacks.categories.map((category) => category.label), { width, height, captioned: Boolean(unitLabel), legend: legend.length > 0, ...barExtent(stacks, { references, valueDomain }) }),
    [stacks, references, valueDomain, width, height, unitLabel, legend],
  );
  const categoryLabels = useMemo(() => stacks.categories.map((category) => category.label), [stacks]);
  const frame = useMemo(() => barReferenceFrame(layout, categoryLabels), [layout, categoryLabels]);
  const anchorOf = useCallback(
    (order: number): Point2D | null => {
      const segment = stacks.segments[order];
      if (!segment) return null;
      const rect = barRect(segment, layout.offset + segment.category * layout.rowHeight, layout);
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    },
    [stacks, layout],
  );
  const model = useStackModel(stacks, shell, { unitLabel, stacked, incomplete: -1 }, anchorOf);
  const handlers = useMarkHandlers(shell.tip, model);
  const { activeIndex } = shell.tip;
  return (
    <ChartSurface
      shell={shell}
      kind="bar"
      height={height}
      contentHeight={layout.contentHeight}
      empty={stacks.segments.length === 0}
      summary={stackSummary(stacks, shell, -1, references)}
      model={model}
      aria-label={props["aria-label"]}
      unitLabel={unitLabel}
      motion={props.motion}
      testId={props.testId}
      className={props.className}
    >
      {legend.length > 0 ? <ChartLegendRow items={legend} x={layout.left} width={layout.right - layout.left} y={layout.legendY} moreLabel={shell.labels.legendMore} testId={props.testId} /> : null}
      {layout.zeroX === null ? null : (
        <line data-part="chart-zero" x1={layout.zeroX} x2={layout.zeroX} y1={layout.offset} y2={layout.offset + stacks.categories.length * layout.rowHeight} stroke={CHART_TOKENS.reference} strokeWidth={1} pointerEvents="none" />
      )}
      {stacks.categories.map((category) => (
        <BarRow
          key={`${category.index}-${category.label}`}
          category={category}
          layout={layout}
          width={width}
          stacked={stacked}
          fills={fills}
          activeIndex={rowActive(category, activeIndex)}
          handlers={handlers}
        />
      ))}
      <ReferenceLines references={references} frame={frame} />
    </ChartSurface>
  );
});

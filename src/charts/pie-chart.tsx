"use client";

import { memo, useMemo } from "react";

import { CHART_HEIGHT, CHART_TOKENS } from "../chart-theme";
import { formatPercent } from "../format";
import { ChartSurface, chartSummary, dimOpacity, summaryItems, useChartShell, type ChartShell } from "./chart-shell";
import { LEGEND_FONT, fitLabel, pieValue, pieSlices, pieTotal, seriesColor, type PieGeometry, type PieSlice, type Point2D } from "./geometry";
import { useMarkHandlers, type ChartInteractionModel, type ChartMarkHandlers } from "./interaction";
import type { ChartTooltipContent } from "./tooltip";
import type { ChartPoint, PieChartProps } from "./types";

/** 图例:首行顶边、行距、色块边长。 */
const LEGEND = { top: 24, row: 22, swatch: 10 } as const;

interface PieLayout extends PieGeometry {
  legendX: number;
  legendWidth: number;
  legendRows: number;
}

function clampRatio(ratio: number | undefined): number {
  const value = ratio ?? 0.5;
  return Number.isFinite(value) ? Math.min(Math.max(value, 0), 0.95) : 0.5;
}

function pieLayout(width: number, height: number, innerRadius: number | undefined): PieLayout {
  const outer = Math.max(16, (Math.min(height, width * 0.5) - 24) / 2);
  const cx = Math.max(outer + 12, Math.min(width * 0.3, 220));
  const legendX = Math.min(cx + outer + 28, Math.max(width - 80, cx + outer + 12));
  return {
    cx,
    cy: height / 2,
    outer,
    inner: outer * clampRatio(innerRadius),
    legendX,
    legendWidth: Math.max(0, width - legendX - LEGEND.swatch - 16),
    legendRows: Math.max(1, Math.floor((height - LEGEND.top) / LEGEND.row)),
  };
}

function sliceTooltip(point: ChartPoint, total: number, shell: ChartShell, unitLabel?: string): ChartTooltipContent {
  const value = pieValue(point);
  return {
    label: point.label,
    series: point.series,
    valueText: shell.format(value),
    unitLabel,
    detailText: formatPercent(value / total, { locale: shell.locale }),
  };
}

/** 图例实际画出的行数:放得下就全画;放不下留最后一行写「+N 项」。 */
function legendShown(count: number, rows: number): number {
  return count > rows ? Math.max(0, rows - 1) : count;
}

/** 键盘浏览时提示框的锚点:有扇区 → 扇区中线与环宽中点;值为 0 → 对应图例行(或「+N」行)。 */
function sliceAnchor(slices: readonly PieSlice[], index: number, layout: PieLayout, count: number): Point2D {
  const slice = slices[index];
  if (slice?.d) {
    const before = slices.slice(0, index).reduce((sum, item) => sum + item.ratio, 0);
    const angle = -Math.PI / 2 + (before + slice.ratio / 2) * Math.PI * 2;
    const radius = (layout.inner + layout.outer) / 2;
    return { x: layout.cx + radius * Math.cos(angle), y: layout.cy + radius * Math.sin(angle) };
  }
  const row = Math.min(index, legendShown(count, layout.legendRows));
  return { x: layout.legendX, y: LEGEND.top + row * LEGEND.row + LEGEND.swatch / 2 };
}

interface SlicesProps {
  slices: readonly PieSlice[];
  activeIndex: number | null;
  handlers: ChartMarkHandlers;
}

const Slices = memo(function Slices({ slices, activeIndex, handlers }: SlicesProps) {
  return (
    <g data-part="chart-slices">
      {slices.map((slice) =>
        slice.d ? (
          <path
            key={`${slice.index}-${slice.point.label}`}
            data-mark-index={slice.index}
            data-point-label={slice.point.label}
            data-point-value={slice.point.value === null ? "" : String(slice.point.value)}
            data-active={activeIndex === slice.index || undefined}
            d={slice.d}
            fill={slice.fill}
            fillRule="evenodd"
            opacity={dimOpacity(activeIndex, slice.index)}
            stroke={activeIndex === slice.index ? CHART_TOKENS.tooltip.background : "none"}
            strokeWidth={activeIndex === slice.index ? 1.5 : 0}
            {...handlers}
          />
        ) : null,
      )}
    </g>
  );
});

interface LegendProps {
  data: readonly ChartPoint[];
  layout: PieLayout;
  width: number;
  palette: readonly string[];
  activeIndex: number | null;
  handlers: ChartMarkHandlers;
  moreLabel: (count: number) => string;
}

/**
 * SVG 内图例:悬停 / 点按图例行 = 悬停对应扇区(标签被截断时也能读全名)。
 * 行数放不下时最后一行写「+N 项」,值为 0、没有扇区的类别也不会无声消失;它们仍可用方向键逐项查看。
 */
const Legend = memo(function Legend({ data, layout, width, palette, activeIndex, handlers, moreLabel }: LegendProps) {
  const shown = legendShown(data.length, layout.legendRows);
  const hidden = data.length - shown;
  const textX = layout.legendX + LEGEND.swatch + 8;
  return (
    <g data-part="chart-legend">
      {data.slice(0, shown).map((point, index) => {
        const y = LEGEND.top + index * LEGEND.row;
        return (
          <g key={`${index}-${point.label}`} data-part="chart-legend-item" data-mark-index={index} data-point-label={point.label} opacity={dimOpacity(activeIndex, index)} {...handlers}>
            <rect x={layout.legendX} y={y - 4} width={Math.max(0, width - layout.legendX - 4)} height={LEGEND.row - 2} fill="transparent" />
            <rect x={layout.legendX} y={y} width={LEGEND.swatch} height={LEGEND.swatch} rx={2} fill={seriesColor(palette, index)} pointerEvents="none" />
            <text x={textX} y={y + LEGEND.swatch - 1} fill={CHART_TOKENS.axis} fontSize={LEGEND_FONT} pointerEvents="none">
              {fitLabel(point.label, layout.legendWidth, LEGEND_FONT)}
            </text>
          </g>
        );
      })}
      {hidden > 0 ? (
        <text data-part="chart-legend-more" x={textX} y={LEGEND.top + shown * LEGEND.row + LEGEND.swatch - 1} fill={CHART_TOKENS.axis} fontSize={LEGEND_FONT} pointerEvents="none">
          {moreLabel(hidden)}
        </text>
      ) : null}
    </g>
  );
});

function usePieModel(props: PieChartProps, shell: ChartShell, layout: PieLayout, slices: readonly PieSlice[], total: number): ChartInteractionModel {
  const { data, unitLabel } = props;
  return useMemo(
    () => ({
      count: data.length,
      contentOf: (index) => {
        const point = data[index];
        return point && total > 0 ? sliceTooltip(point, total, shell, unitLabel) : null;
      },
      anchorOf: (index) => sliceAnchor(slices, index, layout, data.length),
    }),
    [data, unitLabel, shell, layout, slices, total],
  );
}

/**
 * 占比图:缺省环形(`innerRadius` 0.5,0 = 实心饼),自 12 点钟方向顺时针;单一类别占 100% 画成满环。
 * 悬停 / 点按扇区或图例行显示数值与占比,其余扇区调暗;聚焦后方向键逐项查看。
 * 值 ≤ 0 的类别不画扇区(份额不能为负,提示框与摘要按 0),但保留在图例里。扇区按 `colors` 色板取色(不认 `color`:各扇区必须可区分)。
 */
export const PieChart = memo(function PieChart(props: PieChartProps) {
  const height = props.height ?? CHART_HEIGHT;
  const shell = useChartShell(props);
  const { data, innerRadius } = props;
  const { width, palette } = shell;
  const layout = useMemo(() => pieLayout(width, height, innerRadius), [width, height, innerRadius]);
  const total = useMemo(() => pieTotal(data), [data]);
  const slices = useMemo(() => pieSlices(data, total, layout, palette), [data, total, layout, palette]);
  const model = usePieModel(props, shell, layout, slices, total);
  const handlers = useMarkHandlers(shell.tip, model);
  const { activeIndex } = shell.tip;
  return (
    <ChartSurface
      shell={shell}
      kind="pie"
      height={height}
      empty={total <= 0}
      summary={chartSummary(summaryItems(data, pieValue), shell)}
      model={model}
      aria-label={props["aria-label"]}
      unitLabel={props.unitLabel}
      motion={props.motion}
      testId={props.testId}
      className={props.className}
    >
      <Slices slices={slices} activeIndex={activeIndex} handlers={handlers} />
      <Legend data={data} layout={layout} width={width} palette={palette} activeIndex={activeIndex} handlers={handlers} moreLabel={shell.labels.legendMore} />
    </ChartSurface>
  );
});

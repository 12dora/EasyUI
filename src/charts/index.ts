"use client";

/**
 * `@easy-enterprise/ui/charts` — 无图表库依赖的自绘 SVG 图表与图表小工具。
 * 不进根入口;Next 宿主在客户端组件里 import。五种图(LineChart / ColumnChart / BarChart / PieChart / ComboChart)、热力格(HeatmapChart)
 * 与小工具(CompositionBar / CountSegmentBar)之外,几何、轴与提示框也导出,给宿主拼自定义图;
 * 换指标的淡入淡出用 primitives 的 `KeyedCrossfade lockHeight`。
 */
export {
  AXIS_FONT,
  FALLBACK_WIDTH,
  LEGEND_FONT,
  TOOLTIP_ESTIMATE,
  TOOLTIP_OFFSET,
  bandLayout,
  barChartHeight,
  barPadLeft,
  barValue,
  chartTransitionKey,
  clampTooltipPosition,
  domainTicks,
  fitLabel,
  labelWidth,
  lineSegments,
  lineValue,
  linePath,
  linearScale,
  nearestIndexByX,
  niceMax,
  niceStep,
  niceTicks,
  pieSlices,
  pieTotal,
  pieValue,
  seriesColor,
  seriesColorMap,
  type Band,
  type BarHeightOptions,
  type NiceTicks,
  type PieGeometry,
  type PieSlice,
  type Point2D,
} from "./geometry";
export {
  DOT_MIN_SPACING,
  alignedTicks,
  areaPath,
  categoryStacks,
  divergingIndex,
  incompleteIndex,
  legendRow,
  ordinalIndex,
  restingDots,
  sequentialIndex,
  splitIncomplete,
  type CategoryStack,
  type CategoryStacks,
  type DivergingSide,
  type IncompleteSplit,
  type LegendRowLayout,
  type LegendRowOptions,
  type LegendSlot,
  type StackSegment,
} from "./series-geometry";
export { TICK_GAP, categoryTicks, defaultCategoryTick, type CategoryTick } from "./category-ticks";
export { useChartMountAnimation } from "./use-chart-mount-animation";
export type {
  BarChartProps,
  ChartBaseProps,
  ChartCategoryAxisProps,
  ChartCategoryTick,
  ChartIncompleteProps,
  ChartPoint,
  ChartRamp,
  ChartReference,
  ChartTickFormatProps,
  ChartTooltipRow,
  ChartTooltipState,
  ChartValueAxisProps,
  ChartValueScale,
  ColumnChartProps,
  ComboChartProps,
  ComboLineSeries,
  LineChartProps,
  PieChartProps,
} from "./types";
export { CompositionBar, type CompositionBarLabels, type CompositionBarProps, type CompositionSegment } from "./composition-bar";
export type { BarLegend, BarSegment, BarSize } from "./composition-bar-track";
export { CountSegmentBar, type CountSegment, type CountSegmentBarLabels, type CountSegmentBarProps } from "./count-segment-bar";
export { COUNT_SEGMENT_BAR_LABEL_CATALOG } from "./count-segment-bar-labels";
export { HeatmapChart, heatmapLevel, type HeatmapCell, type HeatmapChartProps } from "./heatmap-chart";
export { HEATMAP_LABEL_CATALOG, type HeatmapChartLabels } from "./heatmap-labels";
export { LineChart } from "./line-chart";
export { ColumnChart } from "./column-chart";
export { BarChart } from "./bar-chart";
export { PieChart } from "./pie-chart";
export { ComboChart } from "./combo-chart";
export { ChartLegendRow, type ChartLegendItem, type ChartLegendRowProps } from "./legend";
export {
  ChartTooltip,
  ChartUnitCaption,
  createChartTooltipPosition,
  useChartTooltip,
  type ChartInputSource,
  type ChartPointer,
  type ChartTooltipApi,
  type ChartTooltipContent,
  type ChartTooltipPosition,
  type ChartTooltipProps,
  type ChartUnitCaptionProps,
} from "./tooltip";
export { useMergedChartRefs, type ChartRef } from "./measure";
export { AxisX, AxisY, axisFromTicks, valueAxis, type AxisXProps, type AxisYProps, type ValueAxis, type ValueAxisOptions } from "./axis";
export { CHART_LABEL_CATALOG, type ChartLabels, type ChartReferenceParts, type ChartSeriesRangeParts, type ChartSummaryParts } from "./chart-labels";

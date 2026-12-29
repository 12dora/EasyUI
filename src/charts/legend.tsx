"use client";

import { memo } from "react";

import { CHART_TOKENS } from "../chart-theme";
import { LEGEND_FONT } from "./geometry";
import { legendRow } from "./series-geometry";

/** 图例条高度(px):图区顶部为它让出的空间。 */
export const LEGEND_BAND = 18;
const SWATCH = 10;
const SWATCH_GAP = 6;
const ITEM_GAP = 14;
const MORE_WIDTH = 44;

export interface ChartLegendItem {
  label: string;
  color: string;
  /** `line` = 线段色块(折线序列);`dashed` = 虚线色块(未完成期);缺省方块(柱 / 条序列)。 */
  mark?: "square" | "line" | "dashed";
}

/** 未完成期图例项:三种图统一用轴色虚线色块(表示「虚线 = 未完成期」,不代表某个序列)。 */
export function incompleteLegendItem(label: string): ChartLegendItem {
  return { label, color: CHART_TOKENS.axis, mark: "dashed" };
}

export interface ChartLegendRowProps {
  items: readonly ChartLegendItem[];
  /** 左边起点与可用宽度。 */
  x: number;
  width: number;
  /** 色块顶边。 */
  y: number;
  moreLabel: (count: number) => string;
  testId?: string;
}

function Swatch({ item, x, y }: { item: ChartLegendItem; x: number; y: number }) {
  if (item.mark === "line" || item.mark === "dashed") {
    return <line x1={x} x2={x + SWATCH} y1={y + SWATCH / 2} y2={y + SWATCH / 2} stroke={item.color} strokeWidth={2} strokeDasharray={item.mark === "dashed" ? "3 2" : undefined} />;
  }
  return <rect x={x} y={y} width={SWATCH} height={SWATCH} rx={2} fill={item.color} />;
}

/**
 * 单行 SVG 图例(多序列 / 组合图 / 未完成期):放不下的项省略为「+N 项」。
 * 只作视觉索引(`aria-hidden`),序列名经提示框与读屏播报读出。
 */
export const ChartLegendRow = memo(function ChartLegendRow({ items, x, width, y, moreLabel, testId }: ChartLegendRowProps) {
  const layout = legendRow(
    items.map((item) => item.label),
    width,
    { fontSize: LEGEND_FONT, swatch: SWATCH + SWATCH_GAP, gap: ITEM_GAP, moreWidth: MORE_WIDTH },
  );
  const lastSlot = layout.slots[layout.slots.length - 1];
  const moreX = lastSlot ? x + lastSlot.x + lastSlot.width + ITEM_GAP : x;
  return (
    <g data-part="chart-series-legend" data-test-id={testId ? `${testId}-legend` : undefined} aria-hidden="true" pointerEvents="none">
      {layout.slots.map((slot) => {
        const item = items[slot.index];
        if (!item) return null;
        return (
          <g key={`${slot.index}-${item.label}`} data-part="chart-series-legend-item" data-legend-label={item.label}>
            <Swatch item={item} x={x + slot.x} y={y} />
            <text x={x + slot.x + SWATCH + SWATCH_GAP} y={y + SWATCH - 1} fill={CHART_TOKENS.axis} fontSize={LEGEND_FONT}>
              {slot.text}
            </text>
          </g>
        );
      })}
      {layout.hidden > 0 ? (
        <text x={moreX} y={y + SWATCH - 1} fill={CHART_TOKENS.axis} fontSize={LEGEND_FONT}>
          {moreLabel(layout.hidden)}
        </text>
      ) : null}
    </g>
  );
});

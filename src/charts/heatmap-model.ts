/**
 * HeatmapChart 的纯函数(无 React / DOM):色阶档位、值网格、方向键移动、布局尺寸、默认提示文字。
 */
import type { CSSProperties } from "react";

import { formatNumber } from "../format";
import { AXIS_FONT, labelWidth } from "./geometry";
import { sequentialIndex } from "./series-geometry";

/** 一个格子;`row` / `col` 从 0 起,不在 `rowLabels.length × cols` 内的格子忽略,同一格重复时取最后一个。 */
export interface HeatmapCell {
  row: number;
  col: number;
  value: number;
}

/** 列标签行(`text-caption leading-4`)与图例行(含上方间距)的高度、格间距。 */
const AXIS_PX = 16;
const LEGEND_PX = 26;
export const HEATMAP_GAP_PX = 2;
/** 缺省行高(px)。 */
const ROW_PX = 22;
const COMPACT_ROW_PX = 16;
const ROW_RANGE = { min: 18, max: 40 } as const;
const COMPACT_ROW_RANGE = { min: 12, max: 24 } as const;
/** 单格最小宽度:窄于它时图区横向滚动,不把格子挤成一条线。 */
const MIN_CELL_PX = 14;
const COMPACT_MIN_CELL_PX = 10;
/** 行标签列在最宽标签之外多留的像素。 */
const ROW_LABEL_PAD = 6;

/**
 * 色阶档位:`value` ≤ 0(或不是有限数)、`steps` 不是有限数或 < 1 为 0 = 中性底色;否则 1 … `steps`,按 `value / max` 等分,
 * 任何正值至少是最弱一档,`max` 那一格是最深一档。
 */
export function heatmapLevel(value: number, max: number, steps: number): number {
  if (!(value > 0) || !Number.isFinite(value) || !Number.isFinite(steps) || steps < 1) return 0;
  return 1 + sequentialIndex(value, 0, max, steps);
}

/** 列数:非有限数用 `fallback`,否则向下取整且至少 1。 */
export function heatmapCols(cols: number | undefined, fallback: number): number {
  return cols !== undefined && Number.isFinite(cols) ? Math.max(1, Math.floor(cols)) : fallback;
}

function insideGrid(cell: HeatmapCell, rows: number, cols: number): boolean {
  return Number.isInteger(cell.row) && Number.isInteger(cell.col) && cell.row >= 0 && cell.row < rows && cell.col >= 0 && cell.col < cols;
}

/** 行 × 列的值(下标 = row × cols + col),缺的格子 0;越界、非整数下标的格子忽略,负值 / 非有限值按 0。 */
export function heatmapValues(cells: readonly HeatmapCell[], rows: number, cols: number): number[] {
  const values = new Array<number>(rows * cols).fill(0);
  for (const cell of cells) {
    if (insideGrid(cell, rows, cols)) values[cell.row * cols + cell.col] = cell.value > 0 && Number.isFinite(cell.value) ? cell.value : 0;
  }
  return values;
}

const MOVES: Readonly<Record<string, { row: number; col: number }>> = {
  ArrowRight: { row: 0, col: 1 },
  ArrowLeft: { row: 0, col: -1 },
  ArrowDown: { row: 1, col: 0 },
  ArrowUp: { row: -1, col: 0 },
};

const within = (value: number, count: number): number => Math.min(count - 1, Math.max(0, value));

/** 方向键:←→ 换列、↑↓ 换行(不循环),Home / End 首尾格;没有高亮时 → ↓ 从第一格、← ↑ 从最后一格开始。 */
export function heatmapNextIndex(key: string, current: number | null, rows: number, cols: number): number | null {
  const last = rows * cols - 1;
  if (last < 0) return null;
  if (key === "Home") return 0;
  if (key === "End") return last;
  const move = MOVES[key];
  if (!move) return null;
  if (current === null) return move.row + move.col > 0 ? 0 : last;
  return within(Math.floor(current / cols) + move.row, rows) * cols + within((current % cols) + move.col, cols);
}

export interface HeatmapLayoutInput {
  rowLabels: readonly string[];
  cols: number;
  compact: boolean;
  /** 固定总高度;缺省按行数取固定行高。 */
  height?: number;
  /** 是否画图例(占一行)。 */
  legend: boolean;
}

export interface HeatmapLayout {
  rowPx: number;
  gridStyle: CSSProperties;
}

function rowHeight({ rowLabels, compact, height, legend }: HeatmapLayoutInput): number {
  if (height === undefined) return compact ? COMPACT_ROW_PX : ROW_PX;
  const range = compact ? COMPACT_ROW_RANGE : ROW_RANGE;
  const rows = Math.max(rowLabels.length, 1);
  const free = height - AXIS_PX - (legend ? LEGEND_PX : 0) - rows * HEATMAP_GAP_PX;
  return Math.min(range.max, Math.max(range.min, Math.floor(free / rows)));
}

/** 行高 + 网格样式:行标签列按最宽标签定宽,其余等分;最小宽度 = 每格最小宽度 × 列数。 */
export function heatmapLayout(input: HeatmapLayoutInput): HeatmapLayout {
  const widest = input.rowLabels.reduce((top, label) => Math.max(top, labelWidth(label, AXIS_FONT)), 0);
  const labelColumn = Math.ceil(widest) + ROW_LABEL_PAD;
  const minCell = input.compact ? COMPACT_MIN_CELL_PX : MIN_CELL_PX;
  return {
    rowPx: rowHeight(input),
    gridStyle: {
      gridTemplateColumns: `${labelColumn}px repeat(${input.cols}, minmax(0, 1fr))`,
      minWidth: labelColumn + input.cols * (minCell + HEATMAP_GAP_PX),
      gap: HEATMAP_GAP_PX,
    },
  };
}

export interface HeatmapTooltipInput {
  cell: HeatmapCell;
  rowLabels: readonly string[];
  colLabels?: readonly string[];
  locale: string;
  formatTooltip?: (cell: HeatmapCell) => { title: string; value: string };
}

/** 提示框文字:宿主 `formatTooltip`,缺省 `行标签 列标签` + 千分位数值。 */
export function heatmapTooltipText({ cell, rowLabels, colLabels, locale, formatTooltip }: HeatmapTooltipInput): { title: string; value: string } {
  if (formatTooltip) return formatTooltip(cell);
  const row = rowLabels[cell.row] ?? String(cell.row);
  const col = colLabels?.[cell.col] ?? String(cell.col);
  return { title: `${row} ${col}`, value: formatNumber(cell.value, { locale }) };
}

/** 列标签:每隔 `step` 列写一个,其余空。 */
export function heatmapColLabel(col: number, step: number, colLabels?: readonly string[]): string {
  if (col % Math.max(1, Math.floor(step)) !== 0) return "";
  return colLabels?.[col] ?? String(col);
}

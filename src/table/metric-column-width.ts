import type { ReactNode } from "react";

import { toFiniteNumber, type NumericInput } from "../format";
import { textWidthUnits } from "../primitives/content-width";
import type { MetricValueProps } from "../primitives/metric-value";
import { barMax, formatMetric, type MetricFormat } from "../primitives/metric-value-model";
import { nodeText } from "./node-text";

/**
 * `MetricValue` 数字行的几何(px):行内各段用 `gap-1`(4)隔开。
 * 数字 14px 等宽数字,每位取 9:是 Geist 与各 CJK 回退 UI 字体下的保守上界(实测「10,251」Geist 半粗 / Noto Sans SC 约 43–44px,估 49);千分位逗号 / 小数点 4;其余(% + −)取 12。
 * 单位 12px 说明字,汉字 12px、拉丁约 6px,按 6.5px/units 取整(textWidthUnits 里汉字 = 2 units),同样偏宽(实测「字/秒」约 29,估 33)。
 * 当前选用点 `size-1.5` = 6;最优勾 `Icon size={14}` = 14。
 * 单元格水平内边距 8+8,首 / 末数据列外侧是表格边距(16),按 8+16 = 24 取,顺带当字宽估算余量。
 * 细条轨道 `--easy-metric-bar-width` 缺省 4rem = 64。
 */
const DIGIT_PX = 9;
const SEPARATOR_PX = 4;
const SYMBOL_PX = 12;
const UNIT_UNIT_PX = 6.5;
const PART_GAP_PX = 4;
const CURRENT_DOT_PX = 6;
const BEST_GLYPH_PX = 14;
const CELL_PADDING_PX = 24;
const BAR_TRACK_PX = 64;
const WIDTH_STEP_PX = 4;

export interface MetricWidthSpec<T> {
  pick: (row: T) => NumericInput;
  format: MetricFormat;
  decimals?: number;
  unit?: ReactNode | ((row: T) => ReactNode);
  bar?: MetricValueProps["bar"];
  best?: (row: T) => boolean;
  current?: (row: T) => boolean;
}

/** 数字文字的估宽:数字 / 分隔符 / 其余符号分别取宽。 */
function numberTextPx(text: string): number {
  return Array.from(text).reduce((sum, char) => {
    if (/\d/.test(char)) return sum + DIGIT_PX;
    return sum + (char === "," || char === "." ? SEPARATOR_PX : SYMBOL_PX);
  }, 0);
}

/** 单位的估宽;不是纯文字(多节点、函数组件)的单位按没有算,宿主自己给 `width`。 */
function unitPx(unit: ReactNode): number {
  const text = nodeText(unit);
  return text ? Math.ceil(textWidthUnits(text) * UNIT_UNIT_PX) : 0;
}

/** 一行数字行(当前点 + 数字 + 单位 + 最优勾)的内容宽,不含单元格内边距。 */
function rowContentPx<T>(row: T, spec: MetricWidthSpec<T>): number {
  const number = toFiniteNumber(spec.pick(row));
  if (number === null) return 0;
  const unit = typeof spec.unit === "function" ? (spec.unit as (row: T) => ReactNode)(row) : spec.unit;
  const parts = [
    spec.current?.(row) ? CURRENT_DOT_PX : 0,
    numberTextPx(formatMetric(number, spec.format, spec.decimals)),
    unitPx(unit),
    spec.best?.(row) ? BEST_GLYPH_PX : 0,
  ].filter((px) => px > 0);
  return parts.reduce((sum, px) => sum + px, 0) + PART_GAP_PX * Math.max(parts.length - 1, 0);
}

/**
 * 容下 `rows` 里最宽那一格 `MetricValue` 的列宽(px,向上取到 4 的倍数):内容宽 + 单元格内边距;
 * 开了细条时不小于「细条轨道 + 内边距」,同列的条才一样长。数字行右对齐,放不下会向左溢出被裁掉,所以只能往宽估。
 */
export function metricFitWidth<T>(rows: readonly T[], spec: MetricWidthSpec<T>): number {
  const content = rows.reduce((max, row) => Math.max(max, rowContentPx(row, spec)), 0);
  const floor = barMax(spec.bar, spec.format) === null ? 0 : BAR_TRACK_PX;
  return Math.ceil((Math.max(content, floor) + CELL_PADDING_PX) / WIDTH_STEP_PX) * WIDTH_STEP_PX;
}

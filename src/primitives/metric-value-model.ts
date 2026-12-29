import { formatNumber, formatPercent } from "../format";
import type { ProgressTone } from "./progress-bar";

/** 数字格式:`percent` 输入是比值;`integer` / `number` 原值。 */
export type MetricFormat = "percent" | "number" | "integer";

/** 指标方向:`higher` 越高越好(正确率);`lower` 越低越好(重大错误率、延迟)。 */
export type MetricSense = "higher" | "lower";
/** 好坏分界:`good` 是「算好」的界线,`bad` 是「算差」的界线,方向跟随 `sense`(lower 时 good 是上限、bad 是下限)。 */
export interface MetricThresholds {
  good?: number;
  bad?: number;
}

/** 数轴上 `value` 是否到达 `limit`:`up` 为不小于,`down` 为不大于。 */
function reaches(value: number, limit: number | undefined, direction: "up" | "down"): boolean {
  if (limit === undefined) return false;
  return direction === "up" ? value >= limit : value <= limit;
}

/** 细条色调:到达差线 → danger;最优或到达好线 → success;其余中性。`sense` 决定「到达」的方向。 */
export function metricTone(value: number, sense: MetricSense, thresholds: MetricThresholds | undefined, best: boolean): ProgressTone {
  const goodDirection = sense === "higher" ? "up" : "down";
  if (reaches(value, thresholds?.bad, goodDirection === "up" ? "down" : "up")) return "danger";
  if (best || reaches(value, thresholds?.good, goodDirection)) return "success";
  return "neutral";
}

/** 单元格数字的格式化(`metricColumn` 估算内容宽度时与渲染共用,保证口径一致)。 */
export function formatMetric(value: number, format: MetricFormat, decimals: number | undefined): string {
  if (format === "percent") return formatPercent(value, { decimals });
  return formatNumber(value, { decimals: decimals ?? (format === "integer" ? 0 : 2) });
}

/** 细条满值:没有细条返回 `null`(percent 缺省 1,其余必须给 `max`)。 */
export function barMax(bar: boolean | { max?: number } | undefined, format: MetricFormat): number | null {
  if (!bar) return null;
  const given = typeof bar === "object" ? bar.max : undefined;
  if (given !== undefined) return given;
  return format === "percent" ? 1 : null;
}

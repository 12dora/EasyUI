/**
 * Splitter 面板尺寸的纯计算(不碰 React):面板上下限换算、没有声明 `defaultSize` 时的缺省分配(与 antd 的自动分配同一算法)。
 */

/** 面板的尺寸声明:数字 = px,`"30%"` = 比例。 */
export type PanelLength = number | string;

export interface PanelLimits {
  min?: PanelLength;
  max?: PanelLength;
}

/** 尺寸声明 → px;`"30%"` 按 `total` 换算;换算不了(容器没有尺寸的比例、非法字符串)时为 `undefined`。 */
export function lengthPx(length: PanelLength | undefined, total: number): number | undefined {
  if (typeof length === "number") return Number.isFinite(length) ? length : undefined;
  if (typeof length !== "string" || !length.endsWith("%") || !(total > 0)) return undefined;
  const percent = Number(length.slice(0, -1));
  return Number.isFinite(percent) ? (percent / 100) * total : undefined;
}

/** 上下限 → 占比(0–1);px 上下限在容器尺寸未知时当作没给。 */
function fractionOf(length: PanelLength | undefined, total: number, fallback: number): number {
  if (typeof length === "string" && length.endsWith("%")) {
    const percent = Number(length.slice(0, -1));
    return Number.isFinite(percent) ? percent / 100 : fallback;
  }
  return typeof length === "number" && total > 0 ? length / total : fallback;
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/**
 * 没有一个面板声明 `defaultSize` 时的缺省占比(百分点):平分,平分越界时按上下限贪心分配。
 * 与 antd 自动分配一致;显式给出它,antd 不会退回它内部记着的上一次拖动尺寸。
 */
export function fillPercents(panels: readonly PanelLimits[], total: number): number[] {
  const mins = panels.map((panel) => fractionOf(panel.min, total, 0));
  const maxs = panels.map((panel) => fractionOf(panel.max, total, 1) || 1);
  const avg = 1 / panels.length;
  const fits = Math.max(0, ...mins) <= avg && avg <= Math.min(1, ...maxs);
  const impossible = sum(mins) > 1 && sum(maxs) < 1;
  if (fits || impossible) return panels.map(() => avg * 100);
  let remain = 1 - sum(mins);
  return mins.map((min, index) => {
    const add = Math.min(maxs[index] - min, remain);
    remain -= add;
    return (min + add) * 100;
  });
}

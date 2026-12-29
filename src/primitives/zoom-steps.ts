/** 缩放步进方向:放大或缩小。 */
export type ZoomDirection = "in" | "out";

/** 档位步进容差(百分点):吸收浮点舍入与适合模式落点,避免原地踏步。 */
export const ZOOM_STEP_TOLERANCE = 0.5;

/**
 * 从当前百分比沿升序档位表走到下一个 / 上一个档位;已在端点则停在端点。
 * 档位表为空时原样返回当前值。
 */
export function nextZoomStep(currentPercent: number, direction: ZoomDirection, steps: readonly number[]): number {
  if (steps.length === 0) return currentPercent;
  if (direction === "in") {
    return steps.find((step) => step > currentPercent + ZOOM_STEP_TOLERANCE) ?? steps[steps.length - 1]!;
  }
  for (let index = steps.length - 1; index >= 0; index -= 1) {
    if (steps[index]! < currentPercent - ZOOM_STEP_TOLERANCE) return steps[index]!;
  }
  return steps[0]!;
}

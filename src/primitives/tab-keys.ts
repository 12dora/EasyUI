/**
 * TabList 键盘模型(纯函数):方向键随轴走 —— 横向 ←/→,竖向 ↑/↓;Home / End 两轴通用。
 * 另一轴的方向键不处理(竖向条里 ←/→ 留给页面,横向条里 ↑/↓ 照常滚动)。
 */

export type TabListOrientation = "horizontal" | "vertical";

const KEYS: Record<TabListOrientation, { prev: string; next: string }> = {
  horizontal: { prev: "ArrowLeft", next: "ArrowRight" },
  vertical: { prev: "ArrowUp", next: "ArrowDown" },
};

export interface TabKeyMove {
  /** 目标下标(可能越界,由 `nextEnabledIndex` 取模)。 */
  readonly index: number;
  /** 遇到禁用项时继续找的方向。 */
  readonly step: 1 | -1;
}

/** 该键要移到哪里;本条不处理的键返回 null。 */
export function tabKeyMove(key: string, current: number, count: number, orientation: TabListOrientation): TabKeyMove | null {
  const { prev, next } = KEYS[orientation];
  if (key === next) return { index: current + 1, step: 1 };
  if (key === prev) return { index: current - 1, step: -1 };
  if (key === "Home") return { index: 0, step: 1 };
  if (key === "End") return { index: count - 1, step: -1 };
  return null;
}

/** 从目标下标沿 `step` 找第一个可用项(跳过禁用项,首尾循环);全部禁用时 -1。 */
export function nextEnabledIndex(disabled: readonly boolean[], start: number, step: 1 | -1): number {
  const count = disabled.length;
  for (let i = 0; i < count; i += 1) {
    const index = (((start + i * step) % count) + count) % count;
    if (!disabled[index]) return index;
  }
  return -1;
}

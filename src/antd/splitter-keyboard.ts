/**
 * Splitter 分隔条的键盘调整:antd 的分隔条只有鼠标 / 触摸,没有 tab 停靠点与按键处理。
 * 从面板的精确尺寸(antd 写在 `flex-basis` 上的 px)与各面板的 `min` / `max` 算出相邻两块的新尺寸;
 * 回调与持久化由 `Splitter` 与指针拖动共用。
 */

import { lengthPx, type PanelLimits } from "./splitter-sizes";

/** 方向键 / Home / End 一次移动的百分点;按住 Shift 用大步长。 */
export const SPLITTER_KEY_STEP = 2;
export const SPLITTER_KEY_STEP_LARGE = 10;

/** 分隔条:antd 把它放在 `.ant-splitter > .ant-splitter-bar > [role=separator]`,嵌套的分栏不算。 */
export function separatorsOf(root: Element): HTMLElement[] {
  const found: HTMLElement[] = [];
  for (const bar of Array.from(root.children)) {
    const dragger = Array.from(bar.children).find((node): node is HTMLElement => node instanceof HTMLElement && node.getAttribute("role") === "separator");
    if (dragger) found.push(dragger);
  }
  return found;
}

/** 分隔条所在的分栏根节点。 */
export function splitterRootOf(separator: HTMLElement): HTMLElement | null {
  return separator.parentElement?.parentElement ?? null;
}

/** 按键 → 位置变化(百分点,Home / End 为 ±Infinity);不是调整键时为 null。 */
export function keyDelta(key: string, orientation: string | null, step: number, reverse: boolean): number | null {
  if (key === "Home") return -Infinity;
  if (key === "End") return Infinity;
  const [less, more] = orientation === "horizontal" ? ["ArrowUp", "ArrowDown"] : ["ArrowLeft", "ArrowRight"];
  if (key !== less && key !== more) return null;
  const sign = key === more ? 1 : -1;
  return (reverse ? -sign : sign) * step;
}

/** 面板节点:分栏根下类名以 `-splitter-panel` 结尾的直接子节点(按顺序)。 */
function panelsOf(root: Element): HTMLElement[] {
  return Array.from(root.children).filter(
    (node): node is HTMLElement => node instanceof HTMLElement && Array.from(node.classList).some((name) => name.endsWith("-splitter-panel")),
  );
}

/** antd 写在面板 `flex-basis` 上的精确尺寸(px,未取整);容器量到之前是比例或 `auto`,换算不了时为 NaN。 */
function basisPx(panel: HTMLElement, container: number): number {
  const basis = panel.style.flexBasis;
  if (basis.endsWith("px")) return Number.parseFloat(basis);
  if (basis.endsWith("%") && container > 0) return (Number.parseFloat(basis) / 100) * container;
  return Number.NaN;
}

/** 各面板的精确尺寸(px);有面板换算不了时为 null。 */
function exactSizesOf(root: HTMLElement, vertical: boolean): number[] | null {
  const container = vertical ? root.offsetHeight : root.offsetWidth;
  const sizes = panelsOf(root).map((panel) => basisPx(panel, container));
  return sizes.length > 0 && sizes.every(Number.isFinite) ? sizes : null;
}

/** 位置差小于它(px)视为没动 / 上下限重合(锁定)。 */
const SAME_PX = 1e-6;

/** 分隔条前面那块面板允许的尺寸区间(只动这一对相邻面板,两者之和不变);上下限重合或冲突时为 null(锁定)。 */
function pairRange(sizes: readonly number[], index: number, limits: readonly PanelLimits[], total: number): [number, number] | null {
  const pair = sizes[index] + sizes[index + 1];
  const [start, end] = [limits[index] ?? {}, limits[index + 1] ?? {}];
  const low = Math.max(lengthPx(start.min, total) ?? 0, pair - (lengthPx(end.max, total) ?? total));
  const high = Math.min(lengthPx(start.max, total) ?? total, pair - (lengthPx(end.min, total) ?? 0));
  return high - low > SAME_PX ? [Math.max(0, low), Math.min(pair, high)] : null;
}

export interface KeyboardResizeInput {
  separator: HTMLElement;
  key: string;
  large: boolean;
  /** 各面板的 `min` / `max`(与 `panels` 同序)。 */
  limits: readonly PanelLimits[];
  vertical: boolean;
}

/**
 * 这次按键后各面板的 px 尺寸;不可调(禁用 / 锁定 / 已到边界 / 不是调整键 / 尺寸未知)时为 null。
 * 从面板的精确尺寸与各自的上下限计算(antd 的 ARIA 取值取整过,按它算会越过小数上下限、改动不相邻的面板);
 * 只改分隔条两侧的两块,其余面板原样。
 */
export function resizeByKey({ separator, key, large, limits, vertical }: KeyboardResizeInput): number[] | null {
  const target = keyTarget(separator, key, large);
  const sizes = target ? exactSizesOf(target.root, vertical) : null;
  if (!target || !sizes || target.index + 1 >= sizes.length) return null;
  const { index, delta } = target;
  const total = sizes.reduce((sum, size) => sum + size, 0);
  const range = total > 0 ? pairRange(sizes, index, limits, total) : null;
  if (!range) return null;
  const next = Math.min(range[1], Math.max(range[0], sizes[index] + (delta / 100) * total));
  if (Math.abs(next - sizes[index]) <= SAME_PX) return null;
  const result = [...sizes];
  result[index] = next;
  result[index + 1] = sizes[index] + sizes[index + 1] - next;
  return result;
}

/** 按键落在哪条可用的分隔条上、位置要变多少;禁用的分隔条或不是调整键时为 null。 */
function keyTarget(separator: HTMLElement, key: string, large: boolean): { root: HTMLElement; index: number; delta: number } | null {
  const root = splitterRootOf(separator);
  if (!root || separator.getAttribute("aria-disabled") === "true") return null;
  const index = separatorsOf(root).indexOf(separator);
  const delta = keyDelta(key, separator.getAttribute("aria-orientation"), large ? SPLITTER_KEY_STEP_LARGE : SPLITTER_KEY_STEP, /-rtl\b/.test(root.className));
  return index < 0 || delta === null ? null : { root, index, delta };
}

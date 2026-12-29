/**
 * 进度百分比的统一写法:向下取整(差一点没完成时不显示「100%」),夹紧到 0–100。
 * `ProgressBar` 的 `showPercent` 与 `ProgressList` 的百分比显示共用,宿主做自定义 `valueLabel` 时也可直接调用。
 */
import { formatPercent } from "../format";
import type { ProgressTone } from "./progress-bar";

/** 浮点误差余量:`0.29 * 100` 为 `28.999…`,不该显示成 28%。 */
const FLOOR_EPSILON = 1e-9;

/** 0–100 的进度 → 整数百分比文字(`37%`);非有限数按 0。 */
export function formatProgressPercent(percent: number, locale?: string): string {
  const safe = Number.isFinite(percent) ? Math.min(100, Math.max(0, Math.floor(percent + FLOOR_EPSILON))) : 0;
  return formatPercent(safe / 100, { decimals: 0, locale });
}

/** 色调 → 状态 token(不写死颜色),进度条与时间线共用。 */
export const PROGRESS_TONE_VAR: Record<ProgressTone, string> = {
  neutral: "--ink-faint",
  accent: "--action",
  success: "--evergreen",
  warning: "--status-pending",
  danger: "--signal",
};

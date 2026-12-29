/**
 * 反馈语气 → 图标字形 / 颜色:Toast、InlineNotice 共用这一张表(0.34 起不再用 ASCII「OK / ! / △ / I」字标)。
 *
 * 颜色口径(contrast.test.ts「反馈图标」锁定全部预设 × 明暗 × 主色):
 * - `icon` 落在 paper(Toast 白卡)上,按 WCAG 1.4.11 图形 ≥ 3:1:成功 `--evergreen`、错误 `--signal`、
 *   信息 `--amber`;警告的填充 `--status-pending` 对白底只有 2.46:1,改用 `--status-pending-ink`。
 * - `ink` 落在本语气的实色浅底(`-soft`)上,图标、左色条与文字同色,按文字 ≥ 4.5:1:各语气的 `-ink` 档;
 *   信息 = `--amber`(链接档)在 `--amber-soft` 上。
 * 类名必须是完整字面量,Tailwind 才扫得到。
 */
import type { IconGlyph } from "../icons/icon";

export type FeedbackTone = "success" | "error" | "warning" | "info";

export const FEEDBACK_GLYPH: Record<FeedbackTone, IconGlyph> = {
  success: "checkCircle",
  error: "alertCircle",
  warning: "alertTriangle",
  info: "info",
};

/** 白卡(paper)上的图标 / 色条:文字色 + 背景色两个工具类。 */
export const FEEDBACK_ICON_ON_PAPER: Record<FeedbackTone, { text: string; bg: string }> = {
  success: { text: "text-[rgb(var(--evergreen))]", bg: "bg-[rgb(var(--evergreen))]" },
  error: { text: "text-[rgb(var(--signal))]", bg: "bg-[rgb(var(--signal))]" },
  warning: { text: "text-[rgb(var(--status-pending-ink))]", bg: "bg-[rgb(var(--status-pending-ink))]" },
  info: { text: "text-[rgb(var(--amber))]", bg: "bg-[rgb(var(--amber))]" },
};

/** 实色浅底上的文字 / 图标 / 左色条(同一个 `-ink` 档)。 */
export const FEEDBACK_INK_ON_SOFT: Record<FeedbackTone, { text: string; bg: string }> = {
  success: { text: "text-[rgb(var(--evergreen-ink))]", bg: "bg-[rgb(var(--evergreen-ink))]" },
  error: { text: "text-[rgb(var(--signal-ink))]", bg: "bg-[rgb(var(--signal-ink))]" },
  warning: { text: "text-[rgb(var(--status-pending-ink))]", bg: "bg-[rgb(var(--status-pending-ink))]" },
  info: { text: "text-[rgb(var(--amber))]", bg: "bg-[rgb(var(--amber))]" },
};

/** 实色浅底表面(浅底 + 描边,与 `FEEDBACK_INK_ON_SOFT` 配套过 AA;InlineNotice 与 FloatingBar 共用)。 */
export const FEEDBACK_SOFT_SURFACE: Record<FeedbackTone, string> = {
  error: "border-[rgb(var(--signal))]/30 bg-signal-soft",
  warning: "border-[rgb(var(--status-pending))]/35 bg-status-pending-soft",
  info: "border-[rgb(var(--amber))]/25 bg-amber-soft",
  success: "border-[rgb(var(--evergreen))]/30 bg-evergreen-soft",
};

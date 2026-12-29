/**
 * PdfPreview 的纯函数:页码钳制、缩放档位、适合宽度、画布像素比、按键判定。
 *
 * 缩放百分比以「实际大小」为 100%:PDF 1pt = 1/72 in,CSS 1px = 1/96 in,
 * 所以 100% 对应 pdfjs 视口 scale = 96 / 72。
 */

/** pdfjs 视口 scale 1 → CSS 像素(同 pdf.js viewer 的 PDF_TO_CSS_UNITS)。 */
const PDF_TO_CSS_UNITS = 96 / 72;
export const PDF_ZOOM_MIN = 50;
export const PDF_ZOOM_MAX = 300;
/** 手动缩放档位(百分比)。适合宽度可以落在档位之间,甚至低于下限(窄屏)。 */
const PDF_ZOOM_STEPS: readonly number[] = [50, 67, 75, 90, 100, 110, 125, 150, 175, 200, 250, 300];
/** 单张画布的像素上限(iOS Safari 约 16.7M,再大画不出来)。 */
export const PDF_MAX_CANVAS_PIXELS = 16_777_216;

export type PdfZoom = { mode: "fit" } | { mode: "manual"; percent: number };
export type PdfKeyAction = "prev" | "next" | "zoomIn" | "zoomOut";

/** 页码钳制到 [1, total];total 未知(≤0)时只保证 ≥ 1。非有限值回落到 1。 */
export function clampPage(page: number, total: number): number {
  if (!Number.isFinite(page)) return 1;
  const whole = Math.max(1, Math.trunc(page));
  return total > 0 ? Math.min(whole, total) : whole;
}

/** 从当前实际百分比走到下一个 / 上一个档位;已在端点则停在端点。 */
export function stepZoom(currentPercent: number, direction: "in" | "out"): number {
  if (direction === "in") return PDF_ZOOM_STEPS.find((step) => step > currentPercent + 0.5) ?? PDF_ZOOM_MAX;
  return [...PDF_ZOOM_STEPS].reverse().find((step) => step < currentPercent - 0.5) ?? PDF_ZOOM_MIN;
}

/** 适合宽度的百分比:容器内宽 ÷ 页面在 100% 时的宽度。尺寸未知时回落到 100%。 */
export function fitWidthPercent(containerWidth: number, pageWidthAtScale1: number): number {
  if (containerWidth <= 0 || pageWidthAtScale1 <= 0) return 100;
  return (containerWidth / (pageWidthAtScale1 * PDF_TO_CSS_UNITS)) * 100;
}

/** 当前生效的百分比(适合宽度模式随容器变化)。 */
export function effectivePercent(zoom: PdfZoom, containerWidth: number, pageWidthAtScale1: number): number {
  return zoom.mode === "fit" ? fitWidthPercent(containerWidth, pageWidthAtScale1) : zoom.percent;
}

/** 百分比 → pdfjs 视口 scale(CSS 尺寸,不含设备像素比)。 */
export function cssScaleOf(percent: number): number {
  return (percent / 100) * PDF_TO_CSS_UNITS;
}

/** 画布像素比:跟随 devicePixelRatio,但整张画布不超过 PDF_MAX_CANVAS_PIXELS。 */
export function canvasPixelRatio(cssWidth: number, cssHeight: number, devicePixelRatio: number): number {
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const area = cssWidth * cssHeight;
  if (area <= 0) return dpr;
  return Math.min(dpr, Math.sqrt(PDF_MAX_CANVAS_PIXELS / area));
}

const KEY_ACTIONS: Readonly<Record<string, PdfKeyAction>> = {
  PageUp: "prev",
  ArrowLeft: "prev",
  PageDown: "next",
  ArrowRight: "next",
  "+": "zoomIn",
  "=": "zoomIn",
  "-": "zoomOut",
};

/** 键盘:PageUp/← 上一页,PageDown/→ 下一页,+/= 放大,- 缩小;带 Ctrl/Meta/Alt 的组合留给浏览器。 */
export function pdfKeyAction(key: string, modifiers: { alt: boolean; ctrl: boolean; meta: boolean }): PdfKeyAction | null {
  if (modifiers.alt || modifiers.ctrl || modifiers.meta) return null;
  return KEY_ACTIONS[key] ?? null;
}

/** 文字模板替换:`"{page} / {pages}"` → `"2 / 9"`。 */
export function formatPdfLabel(template: string, values: Readonly<Record<string, number | string>>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match));
}

/**
 * 颜色计算(纯函数,叶子模块):hex ↔ 通道、alpha 叠色、WCAG 2.x 相对亮度与对比度。
 * 对比度测试、JS 侧前景色选择都用它。
 */

/** `#0F172A` → `[15, 23, 42]`。只接受 6 位 hex。 */
export function hexChannels(hex: string): [number, number, number] {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!match) throw new Error(`Unsupported hex colour: ${hex}`);
  return [parseInt(match[1], 16), parseInt(match[2], 16), parseInt(match[3], 16)];
}

function toHexByte(value: number): string {
  return Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, "0").toUpperCase();
}

/** `fg` 以 `alpha` 叠在 `bg` 上的结果(色洗 / 半透明填充落在底面上的实际像素)。 */
export function mixHex(fg: string, bg: string, alpha: number): string {
  const f = hexChannels(fg);
  const b = hexChannels(bg);
  return `#${f.map((c, i) => toHexByte(c * alpha + b[i] * (1 - alpha))).join("")}`;
}

/** sRGB 8 位通道 → 线性 0–1。 */
export function srgbToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG 相对亮度。 */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexChannels(hex).map(srgbToLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 对比度(1–21)。 */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** `a` 向 `b` 混合 `t`(0 = a,1 = b);与定稿预览页 `mix()` 的算法与取整逐字一致。 */
export function mix(a: string, b: string, t: number): string {
  const x = hexChannels(a);
  const y = hexChannels(b);
  return `#${x.map((v, i) => toHexByte(v * (1 - t) + y[i] * t)).join("")}`;
}

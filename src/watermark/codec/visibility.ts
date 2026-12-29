/**
 * 一套编码参数的可见性(S-CIELAB):用覆盖层真实的砖叠在纯色底上,量平均色偏 / 亮度基座与空间 ΔE。
 * 陈列站实验室经还原工具入口(懒加载)取它,和门禁测试(visibility.test.ts)同一套算法。
 */
import { renderOverlayTile } from "./field";
import { overlayVisibility, PX_PER_DEGREE, solidImage, type Rgb, type Visibility } from "./perceptual";
import type { CodecScheme, CodecStyle } from "./style";

export { PX_PER_DEGREE };
export type { Visibility };

/** 可见性门禁(40 CSS px / 度):无色偏、亮度基座在限内、S-CIELAB ΔE 的 P99 与最大值在限内。 */
export const VISIBILITY_GATE = { tint: 0.15, lightness: 0.6, p99: 0.8, max: 1.2 } as const;

/** 超出门禁的项(空数组 = 通过)。 */
export function visibilityFailures(v: Visibility): string[] {
  const out: string[] = [];
  if (Math.abs(v.meanA) > VISIBILITY_GATE.tint) out.push(`|Δa*| ${Math.abs(v.meanA).toFixed(3)} > ${VISIBILITY_GATE.tint}`);
  if (Math.abs(v.meanB) > VISIBILITY_GATE.tint) out.push(`|Δb*| ${Math.abs(v.meanB).toFixed(3)} > ${VISIBILITY_GATE.tint}`);
  if (Math.abs(v.meanL) > VISIBILITY_GATE.lightness) out.push(`|ΔL*| ${Math.abs(v.meanL).toFixed(3)} > ${VISIBILITY_GATE.lightness}`);
  if (v.p99 > VISIBILITY_GATE.p99) out.push(`ΔE P99 ${v.p99.toFixed(3)} > ${VISIBILITY_GATE.p99}`);
  if (v.max > VISIBILITY_GATE.max) out.push(`ΔE max ${v.max.toFixed(3)} > ${VISIBILITY_GATE.max}`);
  return out;
}

/** 载荷只影响哪些格是正、哪些是负,可见性与具体载荷无关:用一个合法载荷。 */
const SAMPLE_DIGITS = "046116860212460836489249";

export interface StyleVisibilityOptions {
  style?: CodecStyle;
  scheme: CodecScheme;
  /** 页面底色(sRGB)。 */
  background: Rgb;
  /** 观看尺度,缺省桌面(40 CSS px / 度)。 */
  pxPerDegree?: number;
}

export function styleVisibility(options: StyleVisibilityOptions): Visibility {
  const tile = renderOverlayTile(SAMPLE_DIGITS, { scheme: options.scheme, scale: 1, style: options.style });
  return overlayVisibility({ tile, scheme: options.scheme, background: solidImage(tile.width, options.background), pxPerDegree: options.pxPerDegree ?? PX_PER_DEGREE.desktop });
}

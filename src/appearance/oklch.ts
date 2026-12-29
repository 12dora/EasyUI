/**
 * OKLab / OKLCH 颜色计算(纯函数,叶子模块):hex ↔ OKLCH、色域内取色(降彩度)、ΔE OK。
 * 图表色板按「手选色相锚点 × 逐个调定的明度 / 彩度」生成,区分度测试用 ΔE OK 衡量(感知均匀,≈0.02 为刚可察觉差)。
 * 矩阵取自 Björn Ottosson 的 OKLab 定稿。
 */
import { hexChannels, srgbToLinear } from "./color-math";

export interface Oklab {
  readonly L: number;
  readonly a: number;
  readonly b: number;
}

export interface Oklch {
  readonly L: number;
  readonly C: number;
  /** 色相角,度,[0, 360)。 */
  readonly h: number;
}

export type LinearRgb = readonly [number, number, number];

/** 线性 0–1 → sRGB 8 位通道(不取整、不截断)。 */
export function linearToSrgb(value: number): number {
  const v = value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;
  return v * 255;
}

export function hexToLinear(hex: string): LinearRgb {
  const [r, g, b] = hexChannels(hex);
  return [srgbToLinear(r), srgbToLinear(g), srgbToLinear(b)];
}

/** 线性 RGB → 最近的 6 位大写 hex(通道截断到 0–255)。 */
export function linearToHex(rgb: LinearRgb): string {
  return `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, linearToSrgb(Math.min(1, Math.max(0, v)))))).toString(16).padStart(2, "0").toUpperCase()).join("")}`;
}

export function linearToOklab([r, g, b]: LinearRgb): Oklab {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

export function oklabToLinear({ L, a, b }: Oklab): LinearRgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export function hexToOklab(hex: string): Oklab {
  return linearToOklab(hexToLinear(hex));
}

export function oklabToOklch({ L, a, b }: Oklab): Oklch {
  const h = (Math.atan2(b, a) * 180) / Math.PI;
  return { L, C: Math.hypot(a, b), h: (h + 360) % 360 };
}

export function oklchToOklab({ L, C, h }: Oklch): Oklab {
  const rad = (h * Math.PI) / 180;
  return { L, a: C * Math.cos(rad), b: C * Math.sin(rad) };
}

export function hexToOklch(hex: string): Oklch {
  return oklabToOklch(hexToOklab(hex));
}

const EPSILON = 1e-4;

function inGamut(rgb: LinearRgb): boolean {
  return rgb.every((v) => v >= -EPSILON && v <= 1 + EPSILON);
}

/**
 * OKLCH → hex。色相与明度保持不变,超出 sRGB 色域时二分降低彩度直到落进色域
 * (比逐通道截断更不容易偏色相)。明度越界(<0 / >1)按纯黑 / 纯白处理。
 */
export function oklchToHex(color: Oklch): string {
  if (color.L <= 0) return "#000000";
  if (color.L >= 1) return "#FFFFFF";
  const L = color.L;
  const at = (C: number) => oklabToLinear(oklchToOklab({ L, C, h: color.h }));
  if (inGamut(at(color.C))) return linearToHex(at(color.C));
  let lo = 0;
  let hi = color.C;
  for (let i = 0; i < 24; i += 1) {
    const mid = (lo + hi) / 2;
    if (inGamut(at(mid))) lo = mid;
    else hi = mid;
  }
  return linearToHex(at(lo));
}

/** 两色在 OKLab 里的欧氏距离(ΔE OK;0.02 左右刚可察觉,0.08 以上是清楚的两种颜色)。 */
export function deltaEOk(a: string, b: string): number {
  const x = hexToOklab(a);
  const y = hexToOklab(b);
  return Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b);
}

/** 色相环上的最短角距(度,0–180)。 */
export function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

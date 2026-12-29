/**
 * 可见性度量:S-CIELAB(Zhang & Wandell 1996)。
 * 8 位 sRGB → XYZ → 对立色(O1 亮度 / O2 红绿 / O3 蓝黄)→ 每个对立色通道各自做空间滤波(已发表的高斯和,
 * 按观看距离换成像素)→ 回 XYZ → CIELAB → 逐像素 ΔE76。
 * 图像按周期处理(圆周卷积):覆盖层砖本身无缝周期,背景取与砖同尺寸的周期图,所以一块砖就是无限平铺的精确结果。
 * 纯 TS、无 DOM:门禁测试(visibility.test.ts)、扫描脚本与陈列站实验室共用。
 */
import type { RgbaImage } from "./plane";
import { blendChannel, OVERLAY_BLEND, type CodecScheme } from "./style";

export type Rgb = readonly [number, number, number];

/** 观看尺度:每度视角多少 CSS px(约 60 cm、96 dpi → 40;高 DPI 笔记本约 60)。 */
export const PX_PER_DEGREE = { desktop: 40, laptop: 60 } as const;

export interface Visibility {
  /** 标记图相对原图的平均 ΔL* / Δa* / Δb*(直流色偏与亮度基座)。 */
  meanL: number;
  meanA: number;
  meanB: number;
  /** 空间滤波后逐像素 ΔE76 的均值、P99 与最大值。 */
  meanE: number;
  p99: number;
  max: number;
}

interface Gaussians {
  weights: readonly number[];
  /** σ,单位:度视角。 */
  spreads: readonly number[];
}

/** Zhang & Wandell 的三个对立色通道滤波器(Johnson & Fairchild 2003 的取值)。 */
const FILTERS: readonly Gaussians[] = [
  { weights: [0.921, 0.105, -0.108], spreads: [0.0283, 0.133, 4.336] },
  { weights: [0.531, 0.33], spreads: [0.0392, 0.494] },
  { weights: [0.488, 0.371], spreads: [0.0536, 0.386] },
];

const RGB_TO_XYZ = [
  [0.4124564, 0.3575761, 0.1804375],
  [0.2126729, 0.7151522, 0.072175],
  [0.0193339, 0.119192, 0.9503041],
] as const;
const XYZ_TO_OPP = [
  [0.279, 0.72, -0.107],
  [-0.449, 0.29, -0.077],
  [0.086, -0.59, 0.501],
] as const;
const WHITE = [0.95047, 1, 1.08883] as const;

type Mat3 = readonly (readonly [number, number, number])[];

function invert3(m: Mat3): Mat3 {
  const [[a, b, c], [d, e, f], [g, h, i]] = m as [[number, number, number], [number, number, number], [number, number, number]];
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  const k = 1 / det;
  return [
    [(e * i - f * h) * k, (c * h - b * i) * k, (b * f - c * e) * k],
    [(f * g - d * i) * k, (a * i - c * g) * k, (c * d - a * f) * k],
    [(d * h - e * g) * k, (b * g - a * h) * k, (a * e - b * d) * k],
  ];
}

const OPP_TO_XYZ = invert3(XYZ_TO_OPP);

const LINEAR = Float32Array.from({ length: 256 }, (_, v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

/** RGBA → 三个对立色平面。 */
function opponentPlanes(image: RgbaImage): Float32Array[] {
  const n = image.width * image.height;
  const planes = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let p = 0; p < n; p++) {
    const r = LINEAR[image.data[p * 4]!]!;
    const g = LINEAR[image.data[p * 4 + 1]!]!;
    const b = LINEAR[image.data[p * 4 + 2]!]!;
    const xyz = RGB_TO_XYZ.map((row) => row[0] * r + row[1] * g + row[2] * b);
    for (let o = 0; o < 3; o++) planes[o]![p] = XYZ_TO_OPP[o]![0] * xyz[0]! + XYZ_TO_OPP[o]![1] * xyz[1]! + XYZ_TO_OPP[o]![2] * xyz[2]!;
  }
  return planes;
}

/** 周期高斯核(σ 单位 px):半径 4σ 截断,折叠回 [0, size)。 */
function gaussKernel(sigma: number, size: number): { offsets: Int32Array; weights: Float64Array } {
  const radius = Math.min(Math.floor(size / 2), Math.ceil(4 * sigma));
  const taps = new Float64Array(2 * radius + 1);
  let sum = 0;
  for (let k = -radius; k <= radius; k++) {
    taps[k + radius] = Math.exp(-(k * k) / (2 * sigma * sigma));
    sum += taps[k + radius]!;
  }
  for (let k = 0; k < taps.length; k++) taps[k] = taps[k]! / sum;
  return { offsets: Int32Array.from(taps, (_, k) => k - radius), weights: taps };
}

/** 周期可分离高斯(σ 很大时核近似常数,按均值处理)。 */
function blur(src: Float32Array, size: { width: number; height: number }, sigma: number): Float32Array {
  const { width, height } = size;
  if (sigma > 0.6 * Math.min(width, height)) {
    let mean = 0;
    for (const v of src) mean += v;
    return new Float32Array(src.length).fill(mean / src.length);
  }
  const rowKernel = gaussKernel(sigma, width);
  const colKernel = gaussKernel(sigma, height);
  const tmp = new Float32Array(src.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let k = 0; k < rowKernel.offsets.length; k++) acc += rowKernel.weights[k]! * src[y * width + ((x + rowKernel.offsets[k]! + width) % width)]!;
      tmp[y * width + x] = acc;
    }
  }
  const out = new Float32Array(src.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let k = 0; k < colKernel.offsets.length; k++) acc += colKernel.weights[k]! * tmp[((y + colKernel.offsets[k]! + height) % height) * width + x]!;
      out[y * width + x] = acc;
    }
  }
  return out;
}

function isConstant(plane: Float32Array): boolean {
  const first = plane[0]!;
  for (let i = 1; i < plane.length; i++) if (plane[i] !== first) return false;
  return true;
}

/** 一个对立色通道的 S-CIELAB 滤波:高斯和,总增益归一为 1(直流不变)。 */
function filterPlane(plane: Float32Array, size: { width: number; height: number }, filter: Gaussians, pxPerDegree: number): Float32Array {
  if (isConstant(plane)) return plane;
  const out = new Float32Array(plane.length);
  const total = filter.weights.reduce((a, b) => a + b, 0);
  filter.weights.forEach((weight, k) => {
    const blurred = blur(plane, size, filter.spreads[k]! * pxPerDegree);
    for (let i = 0; i < out.length; i++) out[i] += (weight / total) * blurred[i]!;
  });
  return out;
}

/** 对立色平面 → 每像素 CIELAB(L*, a*, b* 交错)。 */
function opponentToLab(planes: Float32Array[]): Float32Array {
  const n = planes[0]!.length;
  const lab = new Float32Array(n * 3);
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27) * t / 116 + 16 / 116);
  for (let p = 0; p < n; p++) {
    const o = [planes[0]![p]!, planes[1]![p]!, planes[2]![p]!];
    const xyz = OPP_TO_XYZ.map((row) => row[0] * o[0]! + row[1] * o[1]! + row[2] * o[2]!);
    const fx = f(Math.max(0, xyz[0]!) / WHITE[0]);
    const fy = f(Math.max(0, xyz[1]!) / WHITE[1]);
    const fz = f(Math.max(0, xyz[2]!) / WHITE[2]);
    lab[p * 3] = 116 * fy - 16;
    lab[p * 3 + 1] = 500 * (fx - fy);
    lab[p * 3 + 2] = 200 * (fy - fz);
  }
  return lab;
}

function labOf(image: RgbaImage, pxPerDegree: number): Float32Array {
  const size = { width: image.width, height: image.height };
  const planes = opponentPlanes(image).map((plane, o) => filterPlane(plane, size, FILTERS[o]!, pxPerDegree));
  return opponentToLab(planes);
}

/** 原图与标记图(同尺寸、周期)的逐像素 ΔE76(S-CIELAB 滤波之后)与三个分量的平均。 */
export function sCielabEnergy(reference: RgbaImage, marked: RgbaImage, pxPerDegree: number): { energy: Float64Array; meanL: number; meanA: number; meanB: number; a: Float32Array; b: Float32Array } {
  const a = labOf(reference, pxPerDegree);
  const b = labOf(marked, pxPerDegree);
  const n = reference.width * reference.height;
  const energy = new Float64Array(n);
  let meanL = 0;
  let meanA = 0;
  let meanB = 0;
  for (let p = 0; p < n; p++) {
    const dl = b[p * 3]! - a[p * 3]!;
    const da = b[p * 3 + 1]! - a[p * 3 + 1]!;
    const db = b[p * 3 + 2]! - a[p * 3 + 2]!;
    meanL += dl;
    meanA += da;
    meanB += db;
    energy[p] = Math.hypot(dl, da, db);
  }
  return { energy, meanL: meanL / n, meanA: meanA / n, meanB: meanB / n, a, b };
}

/** 原图与标记图(同尺寸、周期)的 S-CIELAB 差异统计。 */
export function sCielabDifference(reference: RgbaImage, marked: RgbaImage, pxPerDegree: number): Visibility {
  const { energy, meanL, meanA, meanB } = sCielabEnergy(reference, marked, pxPerDegree);
  const n = energy.length;
  const sorted = Float64Array.from(energy).sort();
  const meanE = energy.reduce((x, y) => x + y, 0) / n;
  return { meanL, meanA, meanB, meanE, p99: sorted[Math.min(n - 1, Math.floor(0.99 * n))]!, max: sorted[n - 1]! };
}

/** 纯色周期底图。 */
export function solidImage(size: number, color: Rgb): RgbaImage {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let p = 0; p < size * size; p++) data.set([color[0], color[1], color[2], 255], p * 4);
  return { width: size, height: size, data };
}

/** 覆盖层砖按方案的混合模式合成到(周期)底图上;底图尺寸须与砖相同。 */
export function compositeOverlay(background: RgbaImage, tile: RgbaImage, scheme: CodecScheme): RgbaImage {
  if (background.width !== tile.width || background.height !== tile.height) throw new RangeError("底图须与砖同尺寸");
  const mode = OVERLAY_BLEND[scheme];
  const data = new Uint8ClampedArray(background.data);
  for (let p = 0; p < background.width * background.height; p++) {
    for (let c = 0; c < 3; c++) data[p * 4 + c] = blendChannel(background.data[p * 4 + c]!, tile.data[p * 4 + c]!, mode);
  }
  return { width: background.width, height: background.height, data };
}

export interface VisibilityJob {
  tile: RgbaImage;
  scheme: CodecScheme;
  background: RgbaImage;
  /** 每度多少「设备像素」= CSS px/度 × DPR。 */
  pxPerDegree: number;
}

/** 覆盖层砖叠在周期底图上的可见性。 */
export function overlayVisibility(job: VisibilityJob): Visibility {
  return sCielabDifference(job.background, compositeOverlay(job.background, job.tile, job.scheme), job.pxPerDegree);
}

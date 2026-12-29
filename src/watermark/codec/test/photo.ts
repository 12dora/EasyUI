/**
 * 物理拍屏仿真(确定性种子):屏幕 RGB 竖条子像素(通道横向错位)→ 透视(梯形 ±8°、旋转 ±6°,屏幕占画幅 60–90%,
 * 相机 px / CSS px 见 PhotoDistance)
 * → 离焦模糊 → 横向色差(R/B 缩放 ±0.3%)→ Bayer RGGB 采样 + 传感器噪声 → 双线性去马赛克 → 白平衡误差 ±8% → gamma
 * → 高光肩部压缩 → 色度降噪(YCbCr 色度 σ≈1.5)→ 轻度锐化 → 低频彩色摩尔纹(B 通道 ±4)→ 暗角 15%。JPEG 由调用方用 sharp 做。
 * 摩尔纹的高频部分由 CFA 采样与超采样混叠自然产生。
 */
import { mulberry32, type Prng } from "../prng";
import { boxSum } from "../plane";
import { gaussianBlur, homographyFromCamera, type Homography } from "./photo-math";
import type { Rgba } from "./screen";

export interface PhotoParams {
  /** 屏幕中心处的相机 px / 屏幕设备 px。 */
  scale: number;
  /** 屏幕占画幅的比例(其余是黑框与环境)。 */
  fill: number;
  keystoneX: number;
  keystoneY: number;
  rotation: number;
  blur: number;
  gamma: number;
  gains: [number, number, number];
  aberration: number;
  noise: number;
  moire: { freq: number; angle: number; phase: number; amplitude: number };
  exposure: number;
}

/**
 * 拍摄距离:framed = 屏幕占画幅 60–90%(1.0–1.6 相机 px / CSS px,泄露时最常见的拍法);
 * distant = 远拍(0.6–0.85 相机 px / CSS px)。
 */
export type PhotoDistance = "framed" | "distant";

const CSS_SCALE: Record<PhotoDistance, [number, number]> = { framed: [1.0, 1.6], distant: [0.6, 0.85] };

/** 由种子抽一组参数(范围见文件头);dpr = 屏幕设备 px / CSS px。 */
export function photoParams(seed: number, distance: PhotoDistance = "framed", dpr = 1): PhotoParams {
  const rand = mulberry32(seed * 7919 + 13);
  const span = (lo: number, hi: number) => lo + (hi - lo) * rand();
  const [lo, hi] = CSS_SCALE[distance];
  return {
    scale: span(lo, hi) / dpr,
    fill: span(0.6, 0.9),
    keystoneX: span(-8, 8),
    keystoneY: span(-8, 8),
    rotation: span(-6, 6),
    blur: span(1.0, 1.6),
    gamma: span(0.8, 1.25),
    gains: [span(0.92, 1.08), span(0.92, 1.08), span(0.92, 1.08)],
    aberration: span(-0.003, 0.003),
    noise: 3,
    moire: { freq: span(0.02, 0.08), angle: span(0, Math.PI), phase: span(0, 2 * Math.PI), amplitude: 4 },
    exposure: span(0.85, 1.05),
  };
}

const SRGB_TO_LINEAR = Float32Array.from({ length: 256 }, (_, v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

interface Planes3 {
  width: number;
  height: number;
  ch: [Float32Array, Float32Array, Float32Array];
}

/** 拍一张屏幕照片(返回 RGBA,未压缩)。 */
export function simulatePhoto(screen: Rgba, params: PhotoParams, seed: number): Rgba {
  const rand = mulberry32(seed * 104729 + 7);
  const { width, height, h } = photoGeometry(screen, params);
  const optical = captureOptics(linearScreen(screen, (0.8 * params.blur) / params.scale), { width, height, h, params });
  for (const plane of optical.ch) gaussianBlur(plane, width, height, 0.6 * params.blur);
  const raw = bayerSample(optical, params, rand);
  const rgb = demosaic(raw, width, height);
  developImage(rgb, params);
  return toRgba(rgb);
}

/** 相机画幅与相机像素 → 屏幕像素的单应(测试可据此做「已知几何」的上限对照)。 */
export function photoGeometry(screen: { width: number; height: number }, params: PhotoParams): { width: number; height: number; h: Homography } {
  const width = Math.round((screen.width * params.scale) / params.fill);
  const height = Math.round((screen.height * params.scale) / params.fill);
  return { width, height, h: homographyFromCamera({ screen, width, height, params }) };
}

/**
 * 屏幕 → 线性光三平面,并在屏幕坐标里先做大部分镜头模糊(σ 换算成屏幕 px):真实镜头在采样之前模糊,
 * 先采样再模糊会把屏幕上的高频(抖动、子像素)混叠成假的低频纹理。
 */
function linearScreen(screen: Rgba, sigma: number): Planes3 {
  const n = screen.width * screen.height;
  const ch: Planes3["ch"] = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) ch[c][i] = SRGB_TO_LINEAR[screen.data[i * 4 + c]!]!;
  }
  for (const plane of ch) gaussianBlur(plane, screen.width, screen.height, sigma);
  return { width: screen.width, height: screen.height, ch };
}

interface OpticsJob {
  width: number;
  height: number;
  h: Homography;
  params: PhotoParams;
}

/** 相机成像:每个通道按色差缩放取样位置。 */
function captureOptics(screen: Planes3, job: OpticsJob): Planes3 {
  const { width, height } = job;
  const ch: Planes3["ch"] = [new Float32Array(width * height), new Float32Array(width * height), new Float32Array(width * height)];
  for (let c = 0; c < 3; c++) {
    const k = 1 + (c === 0 ? job.params.aberration : c === 2 ? -job.params.aberration : 0);
    for (let y = 0; y < height; y++) sampleRow(screen, { h: job.h, out: ch[c], row: y, width, height, k, c });
  }
  return { width, height, ch };
}

interface RowJob {
  h: Homography;
  out: Float32Array;
  row: number;
  width: number;
  height: number;
  /** 色差缩放。 */
  k: number;
  c: number;
}

/**
 * 一行相机像素:相机坐标按色差缩放后经单应映到屏幕,在像素中心取样。屏幕已按镜头模糊预先低通(σ ≥ 0.8 屏幕 px),
 * 单点取样不再混叠,和对像素面积积分等价。
 */
function sampleRow(screen: Planes3, job: RowJob): void {
  const { h, out, row, width, height, k, c } = job;
  const plane = screen.ch[c as 0 | 1 | 2];
  const shift = 0.5 + (c - 1) / 3;
  const cy = height / 2 + (row + 0.5 - height / 2) * k;
  for (let x = 0; x < width; x++) {
    const cx = width / 2 + (x + 0.5 - width / 2) * k;
    const w = h[6]! * cx + h[7]! * cy + h[8]!;
    out[row * width + x] = bilinear(screen, plane, (h[0]! * cx + h[1]! * cy + h[2]!) / w - shift, (h[3]! * cx + h[4]! * cy + h[5]!) / w - 0.5);
  }
}

/**
 * 屏幕通道平面上的双线性取样(线性光)。竖条子像素:R / G / B 条中心分别在像素内 1/6、1/2、5/6 处(调用方已减去),
 * 镜头模糊(≥ 0.7 屏幕 px)远宽于 1/3 px 的条距,条纹本身被滤掉,只留下各通道 ∓1/3 px 的横向错位。屏外为黑框。
 */
function bilinear(screen: Planes3, plane: Float32Array, x: number, y: number): number {
  if (x < -0.5 || y < -0.5 || x > screen.width - 0.5 || y > screen.height - 0.5) return 0.004;
  const x0 = Math.max(0, Math.min(screen.width - 2, Math.floor(x)));
  const y0 = Math.max(0, Math.min(screen.height - 2, Math.floor(y)));
  const fx = Math.max(0, Math.min(1, x - x0));
  const fy = Math.max(0, Math.min(1, y - y0));
  const i = y0 * screen.width + x0;
  const top = plane[i]! * (1 - fx) + plane[i + 1]! * fx;
  const bottom = plane[i + screen.width]! * (1 - fx) + plane[i + screen.width + 1]! * fx;
  return top * (1 - fy) + bottom * fy;
}

/** RGGB 采样:每像素只留一个通道,加散粒噪声 + 读出噪声(以 8 位色阶计 σ ≈ params.noise)。 */
function bayerSample(img: Planes3, params: PhotoParams, rand: Prng): Float32Array {
  const { width, height } = img;
  const raw = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = cfaColor(x, y) as 0 | 1 | 2;
      const i = y * width + x;
      const v = img.ch[c][i]! * params.exposure * params.gains[c];
      raw[i] = v + gauss(rand) * (params.noise / 255) * (0.5 + Math.sqrt(Math.max(0, v)));
    }
  }
  return raw;
}

function gauss(rand: Prng): number {
  const u = Math.max(1e-9, rand());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
}

/** 双线性去马赛克:每个通道缺的位置取 3×3 邻域里同色样本的均值(两次盒式求和相除)。 */
function demosaic(raw: Float32Array, width: number, height: number): Planes3 {
  const ch: Planes3["ch"] = [new Float32Array(width * height), new Float32Array(width * height), new Float32Array(width * height)];
  for (let c = 0; c < 3; c++) {
    const values = new Float32Array(width * height);
    const present = new Float32Array(width * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (cfaColor(x, y) !== c) continue;
        values[y * width + x] = raw[y * width + x]!;
        present[y * width + x] = 1;
      }
    }
    const sum = boxSum(values, width, height, 1);
    const count = boxSum(present, width, height, 1);
    for (let i = 0; i < sum.length; i++) ch[c][i] = present[i] ? values[i]! : sum[i]! / Math.max(1, count[i]!);
  }
  return { width, height, ch };
}

function cfaColor(x: number, y: number): number {
  return (y & 1) === 0 ? ((x & 1) === 0 ? 0 : 1) : (x & 1) === 0 ? 1 : 2;
}

/** 显影:gamma 编码 → 高光肩部压缩 → 色度降噪 → 锐化 → 低频摩尔纹 → 暗角。原地改写到 0–255。 */
function developImage(img: Planes3, params: PhotoParams): void {
  const tone = toneCurve(params.gamma);
  for (const plane of img.ch) {
    for (let i = 0; i < plane.length; i++) plane[i] = tone[Math.min(TONE_STEPS, Math.max(0, Math.round(plane[i]! * TONE_SCALE)))]!;
  }
  chromaDenoise(img, 1.5);
  sharpenLuma(img);
  addMoireAndVignette(img, params.moire);
}

const TONE_SCALE = 2048;
const TONE_STEPS = 2 * TONE_SCALE;

/** 线性光 0–2 → 0–255 的查表(gamma 编码 + 高光肩部),2048 级 / 单位亮度,误差远小于 1 色阶。 */
function toneCurve(gamma: number): Float32Array {
  return Float32Array.from({ length: TONE_STEPS + 1 }, (_, k) => 255 * shoulder(k / TONE_SCALE) ** (1 / (2.2 * gamma)));
}

/** 低频彩色摩尔纹(只加在 B 通道)与暗角;正弦按 x / y 分离预算。 */
function addMoireAndVignette(img: Planes3, moire: PhotoParams["moire"]): void {
  const { width, height } = img;
  const fx = Math.cos(moire.angle) * moire.freq * 2 * Math.PI;
  const fy = Math.sin(moire.angle) * moire.freq * 2 * Math.PI;
  const sx = Float32Array.from({ length: width }, (_, x) => Math.sin(fx * x));
  const cxs = Float32Array.from({ length: width }, (_, x) => Math.cos(fx * x));
  const rMax = (width * width + height * height) / 4;
  for (let y = 0; y < height; y++) {
    const sy = Math.sin(fy * y + moire.phase);
    const cy = Math.cos(fy * y + moire.phase);
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const vignette = 1 - (0.15 * ((x - width / 2) ** 2 + (y - height / 2) ** 2)) / rMax;
      img.ch[2][i] = (img.ch[2][i]! + moire.amplitude * (sx[x]! * cy + cxs[x]! * sy)) * vignette;
      img.ch[0][i] = img.ch[0][i]! * vignette;
      img.ch[1][i] = img.ch[1][i]! * vignette;
    }
  }
}

/** 高光肩部:0.8 以上按 tanh 压缩到 1,过曝处的细节被压扁但不硬截断。 */
function shoulder(v: number): number {
  return v <= 0.8 ? v : 0.8 + 0.2 * Math.tanh((v - 0.8) / 0.2);
}

/** YCbCr 里把 Cb / Cr 高斯模糊(手机的色度降噪)。 */
function chromaDenoise(img: Planes3, sigma: number): void {
  const n = img.width * img.height;
  const [r, g, b] = img.ch;
  const y = new Float32Array(n);
  const cb = new Float32Array(n);
  const cr = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    y[i] = 0.299 * r[i]! + 0.587 * g[i]! + 0.114 * b[i]!;
    cb[i] = b[i]! - y[i]!;
    cr[i] = r[i]! - y[i]!;
  }
  gaussianBlur(cb, img.width, img.height, sigma);
  gaussianBlur(cr, img.width, img.height, sigma);
  for (let i = 0; i < n; i++) {
    r[i] = y[i]! + cr[i]!;
    b[i] = y[i]! + cb[i]!;
    g[i] = (y[i]! - 0.299 * r[i]! - 0.114 * b[i]!) / 0.587;
  }
}

/** 亮度轻度 USM(σ 1,强度 0.6),三通道同加。 */
function sharpenLuma(img: Planes3): void {
  const n = img.width * img.height;
  const [r, g, b] = img.ch;
  const y = new Float32Array(n);
  for (let i = 0; i < n; i++) y[i] = 0.299 * r[i]! + 0.587 * g[i]! + 0.114 * b[i]!;
  const blurred = Float32Array.from(y);
  gaussianBlur(blurred, img.width, img.height, 1);
  for (let i = 0; i < n; i++) {
    const d = 0.6 * (y[i]! - blurred[i]!);
    r[i] = r[i]! + d;
    g[i] = g[i]! + d;
    b[i] = b[i]! + d;
  }
}

function toRgba(img: Planes3): Rgba {
  const n = img.width * img.height;
  const data = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    data[i * 4] = img.ch[0][i]!;
    data[i * 4 + 1] = img.ch[1][i]!;
    data[i * 4 + 2] = img.ch[2][i]!;
    data[i * 4 + 3] = 255;
  }
  return { width: img.width, height: img.height, data };
}

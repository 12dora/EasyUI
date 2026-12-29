/**
 * 覆盖层场与 RGBA。砖在 [0, 1)² 的环面上定义,按整数设备像素宽 W 在像素中心采样(u = (x + ½) / W),
 * 右缘恰好接上左缘,分数 DPR 下也严格周期。
 *   F = √(1 − 模板占比)·M·C + √模板占比·S,再标准化(均值 0、标准差 1)
 * M = 格符号的 cos² 插值平滑图(和恒为 1,没有格边台阶),C = 带通码片场(若干条谐波线之和),S = 同步模板(若干条谐波线之和);
 * 限幅 / 通道权重 / 抖动取整见 `fieldToRgba`。
 */
import { digitsToInfoBits } from "./bits";
import { DARK_AMPLITUDE_RATIO, DITHER_SEED, GRID } from "./constants";
import { mulberry32 } from "./prng";
import { convEncode } from "./conv";
import { cellSigns, codecLayout, layoutKey, type Harmonic } from "./layout";
import { resolveCodecStyle, type CodecScheme, type CodecTuning, type ResolvedStyle } from "./style";

/** RGBA(不透明),可直接写进 ImageData。 */
export interface RgbaTile {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface OverlayOptions {
  scheme: CodecScheme;
  /** 每 CSS px 的设备像素(DPR)。 */
  scale: number;
  style?: CodecTuning;
}

/** 一块无缝砖(设备像素),宽 = round(GRID × cellPx × scale)。 */
export function renderOverlayTile(digits: string, options: OverlayOptions): RgbaTile {
  return renderCodedTile(convEncode(digitsToInfoBits(digits)), options);
}

/** 由码位直接画砖:测试用它构造「CRC 被破坏」的覆盖层。 */
export function renderCodedTile(coded: Uint8Array, options: OverlayOptions): RgbaTile {
  const style = resolveCodecStyle(options.style);
  const width = tileDevicePx(style.cellPx, options.scale);
  const field = synthesizeField(cellSigns(coded, style), width, style);
  return { width, height: width, data: fieldToRgba(field, { scheme: options.scheme, style, width }) };
}

export function tileDevicePx(cellPx: number, scale: number): number {
  if (!(cellPx > 0) || !(scale > 0)) throw new RangeError("cellPx / scale 须为正数");
  return Math.max(GRID, Math.round(GRID * cellPx * scale));
}

/** 谐波线之和的行累加器:cos(2π(m·u + n·v) + φ) = cos(a_x + φ)·cos(b_y) − sin(a_x + φ)·sin(b_y),u、v 方向各一张表。 */
interface LineTables {
  count: number;
  /** [line][x]:cos / sin(2π·m·u_x + φ)。 */
  cu: Float32Array;
  su: Float32Array;
  /** [line][y]:cos / sin(2π·n·v_y)。 */
  cv: Float32Array;
  sv: Float32Array;
  width: number;
}

function lineTables(lines: readonly Harmonic[], width: number): LineTables {
  const count = lines.length;
  const tables: LineTables = { count, width, cu: new Float32Array(count * width), su: new Float32Array(count * width), cv: new Float32Array(count * width), sv: new Float32Array(count * width) };
  lines.forEach((line, k) => {
    for (let x = 0; x < width; x++) {
      const t = (2 * Math.PI * (x + 0.5)) / width;
      tables.cu[k * width + x] = Math.cos(t * line.m + line.phase);
      tables.su[k * width + x] = Math.sin(t * line.m + line.phase);
      tables.cv[k * width + x] = Math.cos(t * line.n);
      tables.sv[k * width + x] = Math.sin(t * line.n);
    }
  });
  return tables;
}

/** 第 y 行的谐波线之和(每条线等幅 √(2 / 线数),总体 rms = 1)写进 out。 */
function accumulateRow(tables: LineTables, y: number, out: Float32Array): void {
  const { count, width } = tables;
  out.fill(0);
  const gain = Math.sqrt(2 / count);
  for (let k = 0; k < count; k++) {
    const a = gain * tables.cv[k * width + y]!;
    const b = -gain * tables.sv[k * width + y]!;
    const base = k * width;
    for (let x = 0; x < width; x++) out[x] += a * tables.cu[base + x]! + b * tables.su[base + x]!;
  }
}

/** 同步模板场(W×W,rms = 1);解码端互相关用。 */
export function templateField(style: ResolvedStyle, width: number): Float32Array {
  return linesField(codecLayout(style).template, width);
}

/** 码片场(W×W,rms = 1)。 */
export function chipField(style: ResolvedStyle, width: number): Float32Array {
  return linesField(codecLayout(style).chips, width);
}

function linesField(lines: readonly Harmonic[], width: number): Float32Array {
  const tables = lineTables(lines, width);
  const out = new Float32Array(width * width);
  const row = new Float32Array(width);
  for (let y = 0; y < width; y++) {
    accumulateRow(tables, y, row);
    out.set(row, y * width);
  }
  return out;
}

/** 与载荷无关的整块场(码片 / 模板 / 抖动阈值)按砖宽缓存:每分钟换载荷只重算格符号那一项。 */
interface FixedFields {
  chip: Float32Array;
  template: Float32Array;
  noise: Float32Array;
}

const FIXED_CACHE_SIZE = 3;
const fixedCache = new Map<string, FixedFields>();

function fixedFields(style: ResolvedStyle, width: number): FixedFields {
  const key = `${layoutKey(style)}:${width}`;
  let hit = fixedCache.get(key);
  if (!hit) {
    const rand = mulberry32(DITHER_SEED);
    hit = { chip: chipField(style, width), template: templateField(style, width), noise: Float32Array.from({ length: width * width }, () => rand()) };
    fixedCache.set(key, hit);
    if (fixedCache.size > FIXED_CACHE_SIZE) fixedCache.delete(fixedCache.keys().next().value!);
  }
  return hit;
}

/** 格符号(GRID²)→ W×W 场,标准化为均值 0、标准差 1。 */
export function synthesizeField(signs: Int8Array, width: number, style: ResolvedStyle): Float32Array {
  const { chip, template } = fixedFields(style, width);
  const index = new Int32Array(width);
  const weight = new Float32Array(width);
  for (let x = 0; x < width; x++) {
    const u = ((x + 0.5) * GRID) / width - 0.5;
    const i0 = Math.floor(u);
    index[x] = ((i0 % GRID) + GRID) % GRID;
    weight[x] = Math.cos((Math.PI * (u - i0)) / 2) ** 2;
  }
  const field = new Float32Array(width * width);
  const dataGain = Math.sqrt(1 - style.templateShare);
  const tplGain = Math.sqrt(style.templateShare);
  let sum = 0;
  let square = 0;
  for (let y = 0; y < width; y++) {
    const r0 = index[y]! * GRID;
    const r1 = ((index[y]! + 1) % GRID) * GRID;
    const wy = weight[y]!;
    for (let x = 0; x < width; x++) {
      const c0 = index[x]!;
      const c1 = c0 + 1 === GRID ? 0 : c0 + 1;
      const wx = weight[x]!;
      const top = signs[r0 + c0]! * wx + signs[r0 + c1]! * (1 - wx);
      const bottom = signs[r1 + c0]! * wx + signs[r1 + c1]! * (1 - wx);
      const i = y * width + x;
      const v = dataGain * (top * wy + bottom * (1 - wy)) * chip[i]! + tplGain * template[i]!;
      field[i] = v;
      sum += v;
      square += v * v;
    }
  }
  return standardize(field, sum, square);
}

function standardize(field: Float32Array, sum: number, square: number): Float32Array {
  const mean = sum / field.length;
  const scale = 1 / Math.sqrt(Math.max(1e-12, square / field.length - mean * mean));
  for (let i = 0; i < field.length; i++) field[i] = (field[i]! - mean) * scale;
  return field;
}

export interface PaintJob {
  scheme: CodecScheme;
  style: ResolvedStyle;
  width: number;
}

/**
 * 场 → 覆盖层颜色(不透明;配合 `OVERLAY_BLEND`)。场经限幅得 q ∈ [0, 1](q 高 = 页面更亮,两种方案极性一致):
 *   q = clamp(½ + ¼·硬度·F, 0, 1)
 * 每通道 = 基座 + w_c·深度·(q − E[q]),基座对三个通道相同(中性,没有色偏):
 * - 浅色:255 − 深度·(1 − E[q]) + …;值域 [255 − 深度, 255];
 * - 深色:深度'·E[q] + …,深度' = 深度 × DARK_AMPLITUDE_RATIO;值域 [0, 深度']。
 * 取整前加逐像素的白噪声阈值(三个通道共用,E[floor(x + U)] = x),所以亚色阶的深度也保持每通道均值,不引入色偏。
 */
export function fieldToRgba(field: Float32Array, job: PaintJob): Uint8ClampedArray {
  const { style } = job;
  const light = job.scheme === "light";
  const depth = light ? style.amplitude : style.amplitude * DARK_AMPLITUDE_RATIO;
  const q = new Float32Array(field.length);
  let mean = 0;
  for (let i = 0; i < q.length; i++) {
    q[i] = Math.min(1, Math.max(0, 0.5 + 0.25 * style.hardness * field[i]!));
    mean += q[i]!;
  }
  mean /= q.length;
  const { noise } = fixedFields(style, job.width);
  const out = new Uint8ClampedArray(field.length * 4);
  const base = light ? 255 - depth * (1 - mean) : depth * mean;
  for (let i = 0; i < q.length; i++) {
    const ac = depth * (q[i]! - mean);
    const u = noise[i]!;
    const j = i * 4;
    out[j] = Math.floor(base + style.mix[0] * ac + u);
    out[j + 1] = Math.floor(base + style.mix[1] * ac + u);
    out[j + 2] = Math.floor(base + style.mix[2] * ac + u);
    out[j + 3] = 255;
  }
  return out;
}

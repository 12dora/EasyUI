/**
 * 频域同步:观测平面(高通 × 权重)取一块最平坦的 ≤ SPECTRUM_EDGE 见方窗口 → 汉宁窗 → 二维 FFT → 功率谱 / 局部噪声底 = 峰值信噪比图。
 * 模板的每条谐波线 (m, n) 在图像里出现在 f = B·(m, n)(周期 / px)处,B 是 2×2 矩阵(缩放 / 旋转 / 切变)。
 * 先在「砖周期 p × 旋转 θ」网格上按预测线位置累加(封顶的)峰值信噪比,得分相对全部假设的 z 分数够高才算命中(软判决:单条线弱没关系,
 * 十几条线加起来才是证据);再对每条线做亚格点峰位估计、按信噪比 × 稳健权重的最小二乘细化 B。
 * 线集是伪随机的、不对称:同一个 B 同时命中大多数线几乎不可能是巧合(对周期性界面内容也一样)。
 */
import {
  SPECTRUM_EDGE,
  SPECTRUM_FLOOR_RADIUS,
  SPECTRUM_INLIER,
  SPECTRUM_INLIER_SNR,
  SPECTRUM_MAX_ROTATION,
  SPECTRUM_MAX_TILE,
  SPECTRUM_MIN_Z,
  SPECTRUM_SCAN_CAP,
  SPECTRUM_SNR_CAP,
  SPECTRUM_TOP,
} from "./constants";
import { fft2d, nextPow2, parabola } from "./fft";
import type { Harmonic } from "./layout";
import type { Observation } from "./observe";

/** f = B·h:fx = bxx·m + bxy·n,fy = byx·m + byy·n(周期 / 图像 px)。 */
export interface LineMap {
  bxx: number;
  bxy: number;
  byx: number;
  byy: number;
}

export interface SpectralFit {
  map: LineMap;
  /** 命中(峰位残差 ≤ SPECTRUM_INLIER 格、信噪比 ≥ SPECTRUM_INLIER_SNR)的线数。 */
  matched: number;
  /** 假设得分相对全部假设的 z 分数(门槛 SPECTRUM_MIN_Z)。 */
  z: number;
}

export interface Spectrum {
  size: number;
  /** 功率 / 局部噪声底,封顶 SPECTRUM_SNR_CAP;全平面(实输入,功率偶对称)。 */
  snr: Float32Array;
  power: Float64Array;
  /** 3×3 最大值滤波后的 min(snr, SPECTRUM_SCAN_CAP)(扫描打分用,封顶避免单个强峰压倒其余线)。 */
  dilated: Float32Array;
}

/** 窗口左上角与边长(权重质量最大的一块)。 */
function bestWindow(obs: Observation): { x0: number; y0: number; w: number; h: number } {
  const w = Math.min(SPECTRUM_EDGE, obs.width);
  const h = Math.min(SPECTRUM_EDGE, obs.height);
  const stepX = Math.max(1, Math.floor(w / 2));
  const stepY = Math.max(1, Math.floor(h / 2));
  let best = { x0: 0, y0: 0, w, h };
  let bestMass = -1;
  for (let y0 = 0; y0 + h <= obs.height; y0 += stepY) {
    for (let x0 = 0; x0 + w <= obs.width; x0 += stepX) {
      const mass = weightMass(obs, { x0, y0, w, h });
      if (mass > bestMass) {
        bestMass = mass;
        best = { x0, y0, w, h };
      }
    }
  }
  return best;
}

function weightMass(obs: Observation, win: { x0: number; y0: number; w: number; h: number }): number {
  let sum = 0;
  for (let y = win.y0; y < win.y0 + win.h; y += 4) {
    for (let x = win.x0; x < win.x0 + win.w; x += 4) sum += obs.weight[y * obs.width + x]!;
  }
  return sum;
}

export function computeSpectrum(obs: Observation): Spectrum {
  const win = bestWindow(obs);
  const size = Math.max(256, nextPow2(Math.max(win.w, win.h)));
  const re = new Float64Array(size * size);
  const im = new Float64Array(size * size);
  const hannX = hann(win.w);
  const hannY = hann(win.h);
  for (let y = 0; y < win.h; y++) {
    for (let x = 0; x < win.w; x++) {
      const p = (win.y0 + y) * obs.width + win.x0 + x;
      re[y * size + x] = obs.data[p]! * obs.weight[p]! * hannX[x]! * hannY[y]!;
    }
  }
  fft2d(re, im, { width: size, height: size }, false);
  const power = new Float64Array(size * size);
  for (let i = 0; i < power.length; i++) power[i] = re[i]! * re[i]! + im[i]! * im[i]!;
  const snr = noiseNormalized(power, size);
  return { size, snr, power, dilated: dilate(snr.map((v) => Math.min(v, SPECTRUM_SCAN_CAP)), size) };
}

function hann(n: number): Float64Array {
  return Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / n));
}

/** 功率 / 局部均值(盒半径 SPECTRUM_FLOOR_RADIUS,环绕;size 是 2 的幂,用位运算取模),封顶。 */
function noiseNormalized(power: Float64Array, size: number): Float32Array {
  const r = SPECTRUM_FLOOR_RADIUS;
  const mask = size - 1;
  const rowSum = new Float64Array(size * size);
  for (let y = 0; y < size; y++) {
    const row = y * size;
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += power[row + (k & mask)]!;
    for (let x = 0; x < size; x++) {
      rowSum[row + x] = acc;
      acc += power[row + ((x + r + 1) & mask)]! - power[row + ((x - r) & mask)]!;
    }
  }
  const out = new Float32Array(size * size);
  const area = (2 * r + 1) ** 2;
  for (let x = 0; x < size; x++) {
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += rowSum[(k & mask) * size + x]!;
    for (let y = 0; y < size; y++) {
      const floor = acc / area;
      out[y * size + x] = floor > 0 ? Math.min(SPECTRUM_SNR_CAP, power[y * size + x]! / floor) : 0;
      acc += rowSum[((y + r + 1) & mask) * size + x]! - rowSum[((y - r) & mask) * size + x]!;
    }
  }
  return out;
}

/** 3×3 最大值(可分离:先行后列,环绕)。 */
function dilate(snr: Float32Array, size: number): Float32Array {
  const mask = size - 1;
  const rows = new Float32Array(snr.length);
  for (let y = 0; y < size; y++) {
    const row = y * size;
    for (let x = 0; x < size; x++) rows[row + x] = Math.max(snr[row + ((x - 1) & mask)]!, snr[row + x]!, snr[row + ((x + 1) & mask)]!);
  }
  const out = new Float32Array(snr.length);
  for (let y = 0; y < size; y++) {
    const up = ((y - 1) & mask) * size;
    const mid = y * size;
    const down = ((y + 1) & mask) * size;
    for (let x = 0; x < size; x++) out[mid + x] = Math.max(rows[up + x]!, rows[mid + x]!, rows[down + x]!);
  }
  return out;
}

interface Hypothesis {
  period: number;
  angle: number;
  score: number;
  /** 相对本次扫描全部假设得分的 z 分数。 */
  z: number;
}

/** 砖周期网格(px,等比,相邻比使谱峰位置至多移动约 1 格)。 */
function periodGrid(spec: Spectrum, reach: number): { grid: Float64Array; stepLog: number } {
  const stepLog = 1 / (spec.size * 0.45);
  const minPeriod = reach / 0.45;
  const grid: number[] = [];
  for (let period = minPeriod; period < SPECTRUM_MAX_TILE; period *= 1 + stepLog) grid.push(period);
  return { grid: Float64Array.from(grid), stepLog };
}

/** 假设网格扫描:在给定旋转角上扫砖周期,返回按得分排序、互不相邻的前 SPECTRUM_TOP 个 (p, θ)。 */
function scan(spec: Spectrum, lines: readonly Harmonic[], angles: readonly number[]): Hypothesis[] {
  const { size, dilated } = spec;
  const mask = size - 1;
  const reach = Math.max(...lines.map((l) => Math.hypot(l.m, l.n)));
  const { grid, stepLog } = periodGrid(spec, reach);
  const kept: Hypothesis[] = [];
  let total = 0;
  let totalSquare = 0;
  let count = 0;
  const ax = new Float64Array(lines.length);
  const ay = new Float64Array(lines.length);
  for (const angle of angles) {
    const cos = Math.cos(angle) * size;
    const sin = Math.sin(angle) * size;
    lines.forEach((line, k) => {
      ax[k] = line.m * cos - line.n * sin;
      ay[k] = line.m * sin + line.n * cos;
    });
    for (let g = 0; g < grid.length; g++) {
      const inv = 1 / grid[g]!;
      let score = 0;
      for (let k = 0; k < ax.length; k++) {
        // +8192 是 size 的整数倍:负频率也能用位运算取模
        score += dilated[((((ay[k]! * inv + 8192.5) | 0) & mask) * size) + (((ax[k]! * inv + 8192.5) | 0) & mask)]!;
      }
      total += score;
      totalSquare += score * score;
      count += 1;
      keep(kept, { period: grid[g]!, angle, score, z: 0 });
    }
  }
  const mean = total / count;
  const sd = Math.sqrt(Math.max(1e-9, totalSquare / count - mean * mean));
  for (const h of kept) h.z = (h.score - mean) / sd;
  return pickDistinct(kept.sort((p, q) => q.score - p.score), stepLog);
}

const KEPT = SPECTRUM_TOP * 12;

/** 只留得分最高的 KEPT 个(插入排序,够用且不分配 40 万个对象)。 */
function keep(kept: Hypothesis[], candidate: Hypothesis): void {
  if (kept.length >= KEPT && candidate.score <= kept[kept.length - 1]!.score) return;
  let at = kept.length;
  while (at > 0 && kept[at - 1]!.score < candidate.score) at--;
  kept.splice(at, 0, candidate);
  if (kept.length > KEPT) kept.pop();
}

function pickDistinct(sorted: Hypothesis[], stepLog: number): Hypothesis[] {
  const picked: Hypothesis[] = [];
  for (const h of sorted) {
    if (picked.length >= SPECTRUM_TOP) break;
    const near = picked.some((q) => Math.abs(Math.log(h.period / q.period)) < 6 * stepLog && Math.abs(h.angle - q.angle) < 6 * stepLog);
    if (!near) picked.push(h);
  }
  return picked;
}

/** 单条线的亚格点峰位(相对预测位置的偏移,单位:周期 / px)与峰值信噪比(预测位置 ±2 格内的最强峰)。 */
function locateLine(spec: Spectrum, predicted: { fx: number; fy: number }): { dx: number; dy: number; snr: number } {
  const { size, snr, power } = spec;
  const cx = Math.round(predicted.fx * size);
  const cy = Math.round(predicted.fy * size);
  let best = -1;
  let bx = 0;
  let by = 0;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const p = power[wrap(cy + dy, size) * size + wrap(cx + dx, size)]!;
      if (p > best) {
        best = p;
        bx = cx + dx;
        by = cy + dy;
      }
    }
  }
  const peakSnr = snr[wrap(by, size) * size + wrap(bx, size)]!;
  const at = (x: number, y: number) => Math.log(power[wrap(y, size) * size + wrap(x, size)]! + 1e-9);
  const subX = parabola(at(bx - 1, by), at(bx, by), at(bx + 1, by));
  const subY = parabola(at(bx, by - 1), at(bx, by), at(bx, by + 1));
  return { dx: (bx + subX) / size - predicted.fx, dy: (by + subY) / size - predicted.fy, snr: peakSnr };
}

function wrap(v: number, size: number): number {
  return ((v % size) + size) % size;
}

interface Obs {
  m: number;
  n: number;
  fx: number;
  fy: number;
  snr: number;
  /** 最小二乘权重。 */
  weight: number;
}

/** 加权最小二乘:fx = bxx·m + bxy·n、fy = byx·m + byy·n(两个方向共用系数矩阵)。 */
function solveMap(points: readonly Obs[]): LineMap | null {
  let smm = 0;
  let smn = 0;
  let snn = 0;
  let mfx = 0;
  let nfx = 0;
  let mfy = 0;
  let nfy = 0;
  for (const p of points) {
    smm += p.weight * p.m * p.m;
    smn += p.weight * p.m * p.n;
    snn += p.weight * p.n * p.n;
    mfx += p.weight * p.m * p.fx;
    nfx += p.weight * p.n * p.fx;
    mfy += p.weight * p.m * p.fy;
    nfy += p.weight * p.n * p.fy;
  }
  const det = smm * snn - smn * smn;
  if (points.length < 3 || Math.abs(det) < 1e-12) return null;
  return {
    bxx: (snn * mfx - smn * nfx) / det,
    bxy: (smm * nfx - smn * mfx) / det,
    byx: (snn * mfy - smn * nfy) / det,
    byy: (smm * nfy - smn * mfy) / det,
  };
}

function predict(map: LineMap, line: Pick<Harmonic, "m" | "n">): { fx: number; fy: number } {
  return { fx: map.bxx * line.m + map.bxy * line.n, fy: map.byx * line.m + map.byy * line.n };
}

/**
 * 细化:每轮对每条线在预测位置附近找峰,权重 = (信噪比 − 1)⁺ × 稳健因子 1 / (1 + (残差 / 0.5 格)²)(上一轮残差大的线降权),加权最小二乘;
 * 最后统计命中线数(残差 ≤ SPECTRUM_INLIER 格、信噪比 ≥ SPECTRUM_INLIER_SNR)。
 */
export function refineMap(spec: Spectrum, lines: readonly Harmonic[], start: LineMap): SpectralFit | null {
  let map = start;
  let residual = new Float64Array(lines.length);
  let found: Obs[] = [];
  for (let round = 0; round < 5; round++) {
    found = lines.map((line, k) => {
      const pred = predict(map, line);
      const hit = locateLine(spec, pred);
      const robust = round === 0 ? 1 : 1 / (1 + (residual[k]! * spec.size / 0.5) ** 2);
      return { m: line.m, n: line.n, fx: pred.fx + hit.dx, fy: pred.fy + hit.dy, snr: hit.snr, weight: Math.max(0, hit.snr - 1) * robust };
    });
    const next = solveMap(found);
    if (!next) return null;
    map = next;
    residual = Float64Array.from(found, (p) => {
      const q = predict(map, p);
      return Math.hypot(q.fx - p.fx, q.fy - p.fy);
    });
  }
  const inliers = found.filter((p, k) => residual[k]! * spec.size <= SPECTRUM_INLIER && p.snr >= SPECTRUM_INLIER_SNR);
  return { map, matched: inliers.length, z: 0 };
}

/** 假设扫描里最高得分的 z(误报标定用:没有水印的图上它要远低于 SPECTRUM_MIN_Z)。 */
export function bestHypothesisZ(spec: Spectrum, lines: readonly Harmonic[], angles: readonly number[]): number {
  return scan(spec, lines, angles)[0]?.z ?? 0;
}

/** 旋转假设的角度网格(不含 0):±SPECTRUM_MAX_ROTATION,步长使谱峰至多移动约 1 格。 */
export function rotationAngles(size: number): number[] {
  const step = 1 / (size * 0.45);
  const out: number[] = [];
  for (let a = 1; a <= Math.ceil(SPECTRUM_MAX_ROTATION / step); a++) out.push(a * step, -a * step);
  return out;
}

/** 谱里找模板:先只试不旋转(截图),找不到再扫旋转(拍屏);返回 z 分数最高且够 SPECTRUM_MIN_Z 的拟合(没有为 null)。 */
export function findTemplate(spec: Spectrum, lines: readonly Harmonic[]): SpectralFit | null {
  return bestFit(spec, lines, [0]) ?? bestFit(spec, lines, rotationAngles(spec.size));
}

function bestFit(spec: Spectrum, lines: readonly Harmonic[], angles: readonly number[]): SpectralFit | null {
  let best: SpectralFit | null = null;
  for (const h of scan(spec, lines, angles)) {
    if (h.z < SPECTRUM_MIN_Z) break;
    const cos = Math.cos(h.angle) / h.period;
    const sin = Math.sin(h.angle) / h.period;
    const fit = refineMap(spec, lines, { bxx: cos, bxy: -sin, byx: sin, byy: cos });
    if (fit && (!best || h.z > best.z)) best = { ...fit, z: h.z };
  }
  return best;
}

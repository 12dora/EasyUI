/**
 * 砖内布局:格 → 码位与扩频符号(每格承载一个码位,格数多于码位,多出的格重复承载);
 * 同步模板 = 若干条砖谐波上的正弦线,数据码片 = 带通伪随机场(若干条谐波线之和)。
 * 谐波 (m, n) 表示场 cos(2π(m·u + n·v) + φ),(u, v) 是砖内 [0, 1) 坐标;只取上半平面(n > 0,或 n = 0 且 m > 0)。
 * 线的位置与相位由公开种子生成:频带半径随 (格边长, 载波周期) 变化,同一组参数编码端与解码端逐位一致。
 */
import { BAND_HIGH, BAND_LOW, CELL_COUNT, CHIP_SEED, CODED_BITS, GRID, LAYOUT_SEED, LINE_SEPARATION, TEMPLATE_SEED } from "./constants";
import { mulberry32, permutation, pnSigns } from "./prng";
import type { ResolvedStyle } from "./style";

export interface Harmonic {
  m: number;
  n: number;
  /** 相位(弧度)。 */
  phase: number;
}

export interface CodecLayout {
  /** 格下标 → 承载的码位与扩频符号(格下标 = 行 × GRID + 列)。 */
  cellBit: Int32Array;
  cellPn: Int8Array;
  template: Harmonic[];
  chips: Harmonic[];
}

const cache = new Map<string, CodecLayout>();

/** 载波频带的谐波半径范围(整数,单位:周期 / 砖)。 */
export function harmonicBand(style: ResolvedStyle): [number, number] {
  const centre = (GRID * style.cellPx) / style.band;
  return [Math.max(4, Math.round(centre * BAND_LOW)), Math.max(6, Math.round(centre * BAND_HIGH))];
}

/** 线集的缓存键:频带半径与线数(别的参数不影响线的位置)。 */
export function layoutKey(style: ResolvedStyle): string {
  return [...harmonicBand(style), style.templateLines, style.chipLines].join(":");
}

export function codecLayout(style: ResolvedStyle): CodecLayout {
  const band = harmonicBand(style);
  const key = layoutKey(style);
  const hit = cache.get(key);
  if (hit) return hit;
  const template = sampleHarmonics(TEMPLATE_SEED, style.templateLines, { band, taken: [] });
  const chips = sampleHarmonics(CHIP_SEED, style.chipLines, { band, taken: template });
  const order = permutation(LAYOUT_SEED, CELL_COUNT);
  const cellBit = new Int32Array(CELL_COUNT);
  order.forEach((cell, rank) => (cellBit[cell] = rank % CODED_BITS));
  const layout = { cellBit, cellPn: pnSigns(LAYOUT_SEED + 1, CELL_COUNT), template, chips };
  cache.set(key, layout);
  return layout;
}

/** 码位 → 每格 ±1 符号:格 k 承载码位 cellBit[k](码位 0 → +pn,1 → −pn)。 */
export function cellSigns(coded: Uint8Array, style: ResolvedStyle): Int8Array {
  const layout = codecLayout(style);
  const signs = new Int8Array(CELL_COUNT);
  for (let k = 0; k < CELL_COUNT; k++) signs[k] = (coded[layout.cellBit[k]!]! & 1 ? -1 : 1) * layout.cellPn[k]!;
  return signs;
}

/** 翻转与转 90° 的像(转 180° 在实谱里本来就是同一条线)。 */
const DIHEDRAL: ReadonlyArray<(h: { m: number; n: number }) => { m: number; n: number }> = [
  (h) => ({ m: -h.m, n: h.n }),
  (h) => ({ m: h.m, n: -h.n }),
  (h) => ({ m: h.n, n: h.m }),
  (h) => ({ m: -h.n, n: -h.m }),
  (h) => ({ m: -h.n, n: h.m }),
  (h) => ({ m: h.n, n: -h.m }),
];

/** 新线不能是自己(或已有线)的翻转 / 转 90° 的像:线集不对称,配准才分得清朝向。 */
function breaksSymmetry(line: { m: number; n: number }, existing: readonly Harmonic[]): boolean {
  const same = (a: { m: number; n: number }, b: { m: number; n: number }) => Math.hypot(a.m - b.m, a.n - b.n) < 1 || Math.hypot(a.m + b.m, a.n + b.n) < 1;
  return DIHEDRAL.every((f) => !same(f(line), line) && existing.every((other) => !same(f(line), other) && !same(f(other), line)));
}

interface SampleJob {
  band: [number, number];
  taken: readonly Harmonic[];
}

/** 在频带环内随机取 `count` 条谐波线:互相(与 `taken`)至少隔 LINE_SEPARATION,相位均匀随机。 */
function sampleHarmonics(seed: number, count: number, job: SampleJob): Harmonic[] {
  const rand = mulberry32(seed);
  const [lo, hi] = job.band;
  const lines: Harmonic[] = [];
  for (let guard = 0; lines.length < count && guard < 10_000; guard++) {
    const radius = lo + (hi - lo) * Math.sqrt(rand());
    const angle = Math.PI * rand();
    const m = Math.round(radius * Math.cos(angle));
    const n = Math.round(radius * Math.sin(angle));
    const phase = 2 * Math.PI * rand();
    const canonical = n > 0 || (n === 0 && m > 0);
    const inBand = Math.hypot(m, n) >= lo && Math.hypot(m, n) <= hi;
    const apart = [...job.taken, ...lines].every((other) => Math.hypot(other.m - m, other.n - n) >= LINE_SEPARATION && Math.hypot(other.m + m, other.n + n) >= LINE_SEPARATION);
    if (canonical && inBand && apart && breaksSymmetry({ m, n }, [...job.taken, ...lines])) lines.push({ m, n, phase });
  }
  return lines;
}

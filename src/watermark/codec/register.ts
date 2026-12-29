/**
 * 配准:折叠格与模板场做循环互相关,取前 REGISTER_TOP 个峰值作为候选平移,交由匹配滤波与 CRC 校验判定。
 * B 与 −B 的实谱不可分(点对称):先试 +B(整张图没转 180°),都不过 CRC 再试 −B(折叠格翻转后互相关)。
 */
import { FOLD_SIZE, PEAK_EXCLUDE, REGISTER_TOP } from "./constants";
import { fft2d, parabola } from "./fft";
import type { Fold } from "./fold";

export interface Candidate {
  sign: 1 | -1;
  /** 砖坐标平移(周期,[0, 1))。 */
  tu: number;
  tv: number;
  /** 互相关峰值。 */
  strength: number;
}

export interface Spectrum2 {
  re: Float64Array;
  im: Float64Array;
}

export function transform2(field: Float32Array): Spectrum2 {
  const re = Float64Array.from(field);
  const im = new Float64Array(field.length);
  fft2d(re, im, { width: FOLD_SIZE, height: FOLD_SIZE }, false);
  return { re, im };
}

/** 翻转折叠格的频谱:f′(b) = f(S − 1 − b) ⇒ F′(k) = e^{2πi(k1 + k2)/S}·conj(F(k))。 */
function flipped(spec: Spectrum2): Spectrum2 {
  const size = FOLD_SIZE;
  const re = new Float64Array(spec.re.length);
  const im = new Float64Array(spec.im.length);
  for (let k2 = 0; k2 < size; k2++) {
    for (let k1 = 0; k1 < size; k1++) {
      const i = k2 * size + k1;
      const angle = (2 * Math.PI * (k1 + k2)) / size;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      re[i] = spec.re[i]! * c + spec.im[i]! * s;
      im[i] = spec.re[i]! * s - spec.im[i]! * c;
    }
  }
  return { re, im };
}

/** c(Δ) = Σ_b fold(b)·template(b + Δ):频域 conj(F)·T,逆变换取实部。 */
function correlate(fold: Spectrum2, template: Spectrum2): Float64Array {
  const n = fold.re.length;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    re[i] = fold.re[i]! * template.re[i]! + fold.im[i]! * template.im[i]!;
    im[i] = fold.re[i]! * template.im[i]! - fold.im[i]! * template.re[i]!;
  }
  fft2d(re, im, { width: FOLD_SIZE, height: FOLD_SIZE }, true);
  return re;
}

/** 前 count 个互不相邻(PEAK_EXCLUDE 格内只算一个)的正峰,亚格点位置(抛物线)。 */
function topPeaks(corr: Float64Array, sign: 1 | -1, count: number): Candidate[] {
  const size = FOLD_SIZE;
  const work = Float64Array.from(corr);
  const peaks: Candidate[] = [];
  for (let k = 0; k < count; k++) {
    let best = 0;
    for (let i = 1; i < work.length; i++) if (work[i]! > work[best]!) best = i;
    const value = work[best]!;
    if (!(value > 0)) break;
    const bx = best % size;
    const by = Math.floor(best / size);
    const at = (x: number, y: number) => corr[((y + size) % size) * size + ((x + size) % size)]!;
    const dx = bx + parabola(at(bx - 1, by), at(bx, by), at(bx + 1, by));
    const dy = by + parabola(at(bx, by - 1), at(bx, by), at(bx, by + 1));
    peaks.push({ sign, tu: ((dx / size) % 1 + 1) % 1, tv: ((dy / size) % 1 + 1) % 1, strength: value });
    for (let y = -PEAK_EXCLUDE; y <= PEAK_EXCLUDE; y++) {
      for (let x = -PEAK_EXCLUDE; x <= PEAK_EXCLUDE; x++) work[((by + y + size) % size) * size + ((bx + x + size) % size)] = -Infinity;
    }
  }
  return peaks;
}

/** 折叠格(符号 +)与模板频谱做互相关:前 count 个候选(按峰值从高到低)。 */
export function registerPositive(fold: Fold, template: Spectrum2, count = REGISTER_TOP): Candidate[] {
  return topPeaks(correlate(transform2(fold.sum), template), 1, count);
}

/** 符号 −(−B:折叠格翻转后)的候选;只在符号 + 的候选都不过 CRC 时才算(转了 180° 的照片),省一次 FFT 与一轮 Viterbi。 */
export function registerNegative(fold: Fold, template: Spectrum2, count = REGISTER_TOP): Candidate[] {
  return topPeaks(correlate(flipped(transform2(fold.sum)), template), -1, count);
}

/** 最高峰 / 次高峰(同步得分:纯噪声里接近 1,模板越强越大)。 */
export function syncRatio(candidates: readonly Candidate[]): number {
  if (candidates.length === 0) return 0;
  return candidates.length > 1 && candidates[1]!.strength > 0 ? candidates[0]!.strength / candidates[1]!.strength : 99;
}

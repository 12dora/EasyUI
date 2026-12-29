/**
 * 基 2 复数 FFT(原地,Float64Array 实部 / 虚部)与按行列分解的二维 FFT。谱同步(spectrum.ts)与配准互相关(register.ts)用。
 * 同一对调用方共用的峰值亚格点插值 `parabola` 也定义在这里(唯一属主)。
 */

const twiddleCache = new Map<number, { cos: Float64Array; sin: Float64Array; rev: Uint32Array }>();

function tables(n: number): { cos: Float64Array; sin: Float64Array; rev: Uint32Array } {
  const hit = twiddleCache.get(n);
  if (hit) return hit;
  const cos = new Float64Array(n / 2);
  const sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = Math.sin((2 * Math.PI * i) / n);
  }
  const rev = new Uint32Array(n);
  const bits = Math.round(Math.log2(n));
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }
  const entry = { cos, sin, rev };
  twiddleCache.set(n, entry);
  return entry;
}

export function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

/** 一维 FFT:`inverse` 时用共轭旋转因子且不做 1/n 归一(调用方需要时自己除)。 */
function fft1d(re: Float64Array, im: Float64Array, inverse: boolean): void {
  const n = re.length;
  const { cos, sin, rev } = tables(n);
  for (let i = 0; i < n; i++) {
    const j = rev[i]!;
    if (j > i) {
      swap(re, i, j);
      swap(im, i, j);
    }
  }
  const dir = inverse ? 1 : -1;
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    const step = n / size;
    for (let start = 0; start < n; start += size) butterflies(re, im, { start, half, step, dir, cos, sin });
  }
}

interface ButterflyRun {
  start: number;
  half: number;
  step: number;
  dir: number;
  cos: Float64Array;
  sin: Float64Array;
}

function butterflies(re: Float64Array, im: Float64Array, run: ButterflyRun): void {
  const { start, half, step, dir, cos, sin } = run;
  for (let k = 0; k < half; k++) {
    const wr = cos[k * step]!;
    const wi = dir * sin[k * step]!;
    const a = start + k;
    const b = a + half;
    const xr = re[b]! * wr - im[b]! * wi;
    const xi = re[b]! * wi + im[b]! * wr;
    re[b] = re[a]! - xr;
    im[b] = im[a]! - xi;
    re[a] = re[a]! + xr;
    im[a] = im[a]! + xi;
  }
}

function swap(arr: Float64Array, i: number, j: number): void {
  const tmp = arr[i]!;
  arr[i] = arr[j]!;
  arr[j] = tmp;
}

/** 二维 FFT(行主序 w × h,两边都须为 2 的幂)。 */
export function fft2d(re: Float64Array, im: Float64Array, size: { width: number; height: number }, inverse: boolean): void {
  const { width, height } = size;
  for (let y = 0; y < height; y++) {
    fft1d(re.subarray(y * width, (y + 1) * width), im.subarray(y * width, (y + 1) * width), inverse);
  }
  const colRe = new Float64Array(height);
  const colIm = new Float64Array(height);
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      colRe[y] = re[y * width + x]!;
      colIm[y] = im[y * width + x]!;
    }
    fft1d(colRe, colIm, inverse);
    for (let y = 0; y < height; y++) {
      re[y * width + x] = colRe[y]!;
      im[y * width + x] = colIm[y]!;
    }
  }
}

/** 三点抛物线峰值插值:返回峰顶相对中心点 b 的亚格点偏移,限制在 ±0.5 内;中心不是局部峰(二阶差分 ≥ 0)时为 0。 */
export function parabola(a: number, b: number, c: number): number {
  const d = a - 2 * b + c;
  return d < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / d)) : 0;
}

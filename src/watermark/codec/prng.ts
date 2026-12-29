/**
 * 小型确定性伪随机数(mulberry32):模板线、码片线、格排列与扩频符号都由公开种子生成,编码端与解码端逐位一致。
 */
export type Prng = () => number;

/** 返回 [0, 1) 均匀分布;同一种子永远同一序列。 */
export function mulberry32(seed: number): Prng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** n 个 ±1 扩频符号。 */
export function pnSigns(seed: number, n: number): Int8Array {
  const rand = mulberry32(seed);
  const out = new Int8Array(n);
  for (let i = 0; i < n; i++) out[i] = rand() < 0.5 ? -1 : 1;
  return out;
}

/** 0…n−1 的 Fisher–Yates 乱序。 */
export function permutation(seed: number, n: number): Int32Array {
  const rand = mulberry32(seed);
  const out = new Int32Array(n);
  for (let i = 0; i < n; i++) out[i] = i;
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

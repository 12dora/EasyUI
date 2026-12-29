/**
 * 折叠:谱同步给出的线映射 B 把每个像素换成砖坐标 (u, v) = (bxx·dx + byx·dy, bxy·dx + byy·dy)(周期,dx、dy 为到图像中心的像素距离),
 * 观测 × 权重与权重双线性撒进 FOLD_SIZE² 格。图像中心当锚点:B 的误差随离锚点的距离放大,锚点放中间最稳;平移(整砖内的相位)留给配准。
 */
import { FOLD_SIZE, MIN_PIXEL_WEIGHT } from "./constants";
import type { Observation } from "./observe";
import type { LineMap } from "./spectrum";

export interface Fold {
  /** Σ w·x。 */
  sum: Float32Array;
  /** Σ w。 */
  weight: Float32Array;
}

export function foldObservation(obs: Observation, map: LineMap): Fold {
  const size = FOLD_SIZE;
  const sum = new Float32Array(size * size);
  const weight = new Float32Array(size * size);
  const cx = obs.width / 2;
  const cy = obs.height / 2;
  for (let y = 0; y < obs.height; y++) {
    const dy = y + 0.5 - cy;
    for (let x = 0; x < obs.width; x++) {
      const p = y * obs.width + x;
      const w = obs.weight[p]!;
      if (w < MIN_PIXEL_WEIGHT) continue;
      const dx = x + 0.5 - cx;
      const gu = (map.bxx * dx + map.byx * dy) * size - 0.5;
      const gv = (map.bxy * dx + map.byy * dy) * size - 0.5;
      const iu = Math.floor(gu);
      const iv = Math.floor(gv);
      const fu = gu - iu;
      const fv = gv - iv;
      const u0 = ((iu % size) + size) % size;
      const v0 = ((iv % size) + size) % size;
      const u1 = u0 + 1 === size ? 0 : u0 + 1;
      const v1 = v0 + 1 === size ? 0 : v0 + 1;
      const value = obs.data[p]! * w;
      const w00 = (1 - fu) * (1 - fv);
      const w10 = fu * (1 - fv);
      const w01 = (1 - fu) * fv;
      const w11 = fu * fv;
      sum[v0 * size + u0] += value * w00;
      sum[v0 * size + u1] += value * w10;
      sum[v1 * size + u0] += value * w01;
      sum[v1 * size + u1] += value * w11;
      weight[v0 * size + u0] += w * w00;
      weight[v0 * size + u1] += w * w10;
      weight[v1 * size + u0] += w * w01;
      weight[v1 * size + u1] += w * w11;
    }
  }
  return { sum, weight };
}

/** 关于原点翻转(u → −u,v → −v):格中心 (b + ½) / S 翻转后落在 S − 1 − b。B 与 −B 的实谱不可分,两种符号各试一次。 */
export function flipFold(fold: Fold): Fold {
  return { sum: flipArray(fold.sum), weight: flipArray(fold.weight) };
}

function flipArray(array: Float32Array): Float32Array {
  const out = new Float32Array(array.length);
  const size = FOLD_SIZE;
  for (let v = 0; v < size; v++) {
    for (let u = 0; u < size; u++) out[(size - 1 - v) * size + (size - 1 - u)] = array[v * size + u]!;
  }
  return out;
}

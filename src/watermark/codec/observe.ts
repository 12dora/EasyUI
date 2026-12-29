/**
 * 观测平面:高通(减去局部均值,杀掉页面内容的低频)+ 逐像素权重(局部方差越大越不可信,权重 = 1 / (1 + V / V_ref)),
 * 文字 / 边框 / 色块边缘处权重趋近 0,平坦背景处趋近 1。解码的折叠、匹配滤波都吃「高通值 × 权重」。
 */
import { OBSERVE_HP_RADIUS, OBSERVE_VAR_RADIUS, OBSERVE_VAR_REF_MIN } from "./constants";
import { boxMean, type Plane } from "./plane";

export interface Observation extends Plane {
  /** 逐像素权重 0–1。 */
  weight: Float32Array;
}

export function observe(plane: Plane): Observation {
  const { width, height } = plane;
  const mean = boxMean(plane.data, width, height, OBSERVE_HP_RADIUS);
  const data = new Float32Array(plane.data.length);
  const square = new Float32Array(plane.data.length);
  for (let i = 0; i < data.length; i++) {
    const v = plane.data[i]! - mean[i]!;
    data[i] = v;
    square[i] = v * v;
  }
  const variance = boxMean(square, width, height, OBSERVE_VAR_RADIUS);
  const reference = Math.max(OBSERVE_VAR_REF_MIN, lowQuantile(variance));
  const weight = new Float32Array(data.length);
  for (let i = 0; i < weight.length; i++) weight[i] = 1 / (1 + variance[i]! / reference);
  return { width, height, data, weight };
}

/** 方差分布的 25% 分位(平坦区的方差;内容只占少数时不受影响),抽样估计。 */
function lowQuantile(values: Float32Array): number {
  const step = Math.max(1, Math.floor(values.length / 20000));
  const sample: number[] = [];
  for (let i = 0; i < values.length; i += step) sample.push(values[i]!);
  sample.sort((a, b) => a - b);
  return sample[Math.floor(sample.length * 0.25)] ?? 0;
}

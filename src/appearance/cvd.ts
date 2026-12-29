/**
 * 色觉缺陷模拟(纯函数,叶子模块):Machado et al. 2009 严重度 1.0 的线性 RGB 矩阵(红色盲 / 绿色盲 / 蓝黄色盲)。
 * 图表分类色测试用它检查「相邻序列在色弱下仍可区分」。
 */
import { hexToLinear, linearToHex, type LinearRgb } from "./oklch";

export type CvdKind = "protan" | "deutan" | "tritan";

type Matrix = readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]];

const MATRICES: Readonly<Record<CvdKind, Matrix>> = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

export const CVD_KINDS: readonly CvdKind[] = ["protan", "deutan", "tritan"];

/** 把 hex 换成该类色觉缺陷者看到的 hex。 */
export function simulateCvd(hex: string, kind: CvdKind): string {
  const rgb = hexToLinear(hex);
  const m = MATRICES[kind];
  const out = m.map((row) => row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2]);
  return linearToHex(out as unknown as LinearRgb);
}

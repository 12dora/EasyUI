/**
 * 匹配滤波(在折叠格上):每个折叠格换算成砖坐标(含候选平移),乘上该处的码片值,按 cos² 插值权累加到所在的 2×2 个格。
 * 格相关值 b_c = Σ Σw·x·C·h_c 是该格符号的充分统计量(噪声方差 ∝ 1/权重时);同一码位的各格乘扩频符号相加得到软值(正 = 码位 0)。
 * 折叠格是 FOLD_SIZE 的整数分之一采样(码片查表是 CHIP_LUT):双线性权在整张折叠格上不变,每个候选只算一遍。
 */
import { CELL_COUNT, CHIP_LUT, CODED_BITS, FOLD_SIZE, GRID } from "./constants";
import { chipField } from "./field";
import { flipFold, type Fold } from "./fold";
import { codecLayout } from "./layout";
import type { Candidate } from "./register";
import type { ResolvedStyle } from "./style";

const luts = new Map<string, Float32Array>();

function chipLut(style: ResolvedStyle): Float32Array {
  const key = `${style.cellPx}:${style.band}:${style.templateLines}:${style.chipLines}`;
  let lut = luts.get(key);
  if (!lut) {
    lut = chipField(style, CHIP_LUT);
    luts.set(key, lut);
    if (luts.size > 4) luts.delete(luts.keys().next().value!);
  }
  return lut;
}

export interface CellStats {
  /** 各格相关值 Σ w·x·C·h。 */
  corr: Float64Array;
  /** 各格信号能量 Σ w·C²·h²(相关值的方差尺度)。 */
  energy: Float64Array;
}

/** cos²(π t / 2),t ∈ [0, 1] 的查表。 */
const WEIGHT_STEPS = 1024;
const COS2 = Float32Array.from({ length: WEIGHT_STEPS + 1 }, (_, k) => Math.cos((Math.PI * k) / WEIGHT_STEPS / 2) ** 2);

interface AxisTaps {
  /** 每个折叠格在 LUT 里的下标(含平移)。 */
  lut: Int32Array;
  /** 所属的前一格与它的权(后一格 = 1 − 权)。 */
  cell: Int32Array;
  weight: Float32Array;
  /** LUT 双线性的小数部分(整条轴恒定)。 */
  frac: number;
}

function axisTaps(shift: number): AxisTaps {
  const lut = new Int32Array(FOLD_SIZE);
  const cell = new Int32Array(FOLD_SIZE);
  const weight = new Float32Array(FOLD_SIZE);
  const ratio = CHIP_LUT / FOLD_SIZE;
  // 折叠格 b 的中心在砖坐标 (b + ½) / S + t,对应 LUT 位置 (b + ½)·r + t·L − ½ = r·b + s,s = r/2 − ½ + t·L(r = L / S 为整数)
  const s = ratio / 2 - 0.5 + shift * CHIP_LUT;
  const offset = Math.floor(s);
  for (let b = 0; b < FOLD_SIZE; b++) {
    lut[b] = (((ratio * b + offset) % CHIP_LUT) + CHIP_LUT) % CHIP_LUT;
    const g = (((b + 0.5) / FOLD_SIZE + shift) % 1) * GRID - 0.5;
    const i0 = Math.floor(g);
    cell[b] = ((i0 % GRID) + GRID) % GRID;
    weight[b] = COS2[Math.round((g - i0) * WEIGHT_STEPS)]!;
  }
  return { lut, cell, weight, frac: s - offset };
}

export function cellStats(fold: Fold, candidate: Candidate, style: ResolvedStyle): CellStats {
  const source = candidate.sign === 1 ? fold : flipFold(fold);
  const lut = chipLut(style);
  const L = CHIP_LUT;
  const tx = axisTaps(candidate.tu);
  const ty = axisTaps(candidate.tv);
  const corr = new Float64Array(CELL_COUNT);
  const energy = new Float64Array(CELL_COUNT);
  for (let by = 0; by < FOLD_SIZE; by++) {
    const row0 = ty.lut[by]!;
    const row1 = (row0 + 1) % L;
    const r0 = ty.cell[by]! * GRID;
    const r1 = ((ty.cell[by]! + 1) % GRID) * GRID;
    const hv = ty.weight[by]!;
    for (let bx = 0; bx < FOLD_SIZE; bx++) {
      const bin = by * FOLD_SIZE + bx;
      const w = source.weight[bin]!;
      if (w <= 0) continue;
      const col0 = tx.lut[bx]!;
      const col1 = (col0 + 1) % L;
      const chip =
        (lut[row0 * L + col0]! * (1 - tx.frac) + lut[row0 * L + col1]! * tx.frac) * (1 - ty.frac) +
        (lut[row1 * L + col0]! * (1 - tx.frac) + lut[row1 * L + col1]! * tx.frac) * ty.frac;
      const hu = tx.weight[bx]!;
      const c0 = tx.cell[bx]!;
      const c1 = (c0 + 1) % GRID;
      const value = source.sum[bin]! * chip;
      const energyBin = w * chip * chip;
      const h00 = hu * hv;
      const h10 = (1 - hu) * hv;
      const h01 = hu * (1 - hv);
      const h11 = (1 - hu) * (1 - hv);
      corr[r0 + c0] += value * h00;
      corr[r0 + c1] += value * h10;
      corr[r1 + c0] += value * h01;
      corr[r1 + c1] += value * h11;
      energy[r0 + c0] += energyBin * h00 * h00;
      energy[r0 + c1] += energyBin * h10 * h10;
      energy[r1 + c0] += energyBin * h01 * h01;
      energy[r1 + c1] += energyBin * h11 * h11;
    }
  }
  return { corr, energy };
}

/** 格相关值 → CODED_BITS 个码位的软值(正 = 0)。 */
export function softBits(corr: Float64Array, style: ResolvedStyle): Float64Array {
  const layout = codecLayout(style);
  const soft = new Float64Array(CODED_BITS);
  for (let k = 0; k < CELL_COUNT; k++) soft[layout.cellBit[k]!] += layout.cellPn[k]! * corr[k]!;
  return soft;
}

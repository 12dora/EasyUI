/**
 * 还原工具的两张诊断图:观测平面拉伸图(「增强」)与格值图(「折叠砖」,每格 CELL_PX 像素)。
 */
import type { PixelBuffer } from "../decoder/types";
import { CELL_COUNT, CELL_PX, GRID } from "./constants";
import { codecLayout } from "./layout";
import type { CellStats } from "./cells";
import type { Observation } from "./observe";
import type { ResolvedStyle } from "./style";

/** 高通值 × 权重按 ±3σ 拉伸成灰度;权重≈0 的内容边缘显示中灰。 */
export function enhancedView(obs: Observation): PixelBuffer {
  const { width, height } = obs;
  const data = new Uint8ClampedArray(width * height * 4);
  const spread = 3 * Math.max(0.5, rms(obs));
  for (let i = 0; i < width * height; i++) {
    const v = 128 + (127 * obs.data[i]! * obs.weight[i]!) / spread;
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  return { width, height, data };
}

function rms(obs: Observation): number {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < obs.data.length; i += 7) {
    const v = obs.data[i]! * obs.weight[i]!;
    sum += v * v;
    n += 1;
  }
  return n > 0 ? Math.sqrt(sum / n) : 0;
}

/** 格值图:每格 = 相关值 / 能量 × 扩频符号(去扩频后码位 ±1,对齐正确时是清晰的颗粒);没有统计时全灰。 */
export function cellView(stats: CellStats | null, style: ResolvedStyle): PixelBuffer {
  const values = new Float32Array(CELL_COUNT);
  if (stats) {
    const layout = codecLayout(style);
    for (let k = 0; k < CELL_COUNT; k++) values[k] = stats.energy[k]! > 0 ? (layout.cellPn[k]! * stats.corr[k]!) / stats.energy[k]! : 0;
  }
  const side = GRID * Math.round(CELL_PX);
  const cell = Math.round(CELL_PX);
  const data = new Uint8ClampedArray(side * side * 4);
  let peak = 0;
  for (const v of values) peak = Math.max(peak, Math.abs(v));
  const gain = peak > 0 ? 127 / peak : 0;
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const v = 128 + gain * values[Math.floor(y / cell) * GRID + Math.floor(x / cell)]!;
      const j = (y * side + x) * 4;
      data[j] = v;
      data[j + 1] = v;
      data[j + 2] = v;
      data[j + 3] = 255;
    }
  }
  return { width: side, height: side, data };
}

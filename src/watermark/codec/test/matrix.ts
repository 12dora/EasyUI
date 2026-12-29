/**
 * 仿真矩阵的公共件:固定载荷、按方案 / DPR 合成带隐水印的界面截图、跑一次解码并记一行结果。
 */
import { packPayload } from "../../payload";
import { decodeCapture } from "../decode";
import { renderOverlayTile, type RgbaTile } from "../field";
import type { CodecTuning } from "../style";
import type { SimRow } from "./report";
import { compositeTile, syntheticScreen, type Rgba, type ScreenScheme } from "./screen";

interface EnvHost {
  process?: { env?: Record<string, string | undefined> };
}

/** `WATERMARK_SIM=full` 跑完整矩阵(调参用);缺省只跑确定的代表性子集,硬门槛照样断言。 */
export const SIM_FULL = (globalThis as EnvHost).process?.env?.WATERMARK_SIM === "full";

export const SIM_DIGITS = packPayload({ version: 1, siteId: 5, userWmId: 123456, minute: 424242 }) + "0731";

export interface ScreenCase {
  scheme: ScreenScheme;
  dpr: number;
  width: number;
  height: number;
  seed?: number;
  /** 编码参数覆盖(扫描用)。 */
  style?: CodecTuning;
}

/** 界面 + 隐水印(tile 为空时不叠水印)。 */
export function markedScreen(spec: ScreenCase, tile: RgbaTile | null = renderOverlayTile(SIM_DIGITS, { scheme: spec.scheme, scale: spec.dpr, style: spec.style })): Rgba {
  const screen = syntheticScreen({ width: spec.width, height: spec.height, dpr: spec.dpr, scheme: spec.scheme, seed: spec.seed });
  return tile ? compositeTile(screen, tile, spec.scheme) : screen;
}

/** 解码并记一行;解出的数字串与载荷不一致时 error = "wrong"(断言按失败算)。 */
export function decodeRow(name: string, expect: SimRow["expect"], capture: Rgba, style?: CodecTuning): SimRow {
  const started = performance.now();
  const result = decodeCapture(capture, { style });
  const ms = performance.now() - started;
  const wrong = result.ok && result.digits !== SIM_DIGITS;
  return { name, expect, ok: result.ok, sync: result.diagnostics.syncScore, error: wrong ? "wrong" : result.diagnostics.error, ms };
}

/** must 行解出且数字串正确;none 行一律没解出。 */
export function rowPasses(row: SimRow): boolean {
  if (row.expect === "must") return row.ok && row.error !== "wrong";
  if (row.expect === "none") return !row.ok;
  return true;
}

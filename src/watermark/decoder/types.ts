/**
 * 解码管线共用的像素缓冲与结果形状;UI 的「增强图 / 折叠砖」直接吃 PixelBuffer。
 */
import type { WatermarkPayload } from "../payload";

export interface PixelBuffer {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface Point {
  x: number;
  y: number;
}

/** 解码失败原因:图太小 / 谱里没有同步模板 / 有模板但配准不上 / 配准上了但 CRC 不符。 */
export type DecodeErrorCode = "too_small" | "no_lattice" | "no_signal" | "crc";

export interface DecodeDiagnostics {
  stages: string[];
  /** 输入尺寸与封顶后的处理尺寸(px)。 */
  input: Point;
  processed: Point;
  /** 同步模板的谱拟合:砖的两条边向量(处理尺寸下的 px)与命中的谐波线数;谱里没有模板为 null。 */
  lattice: { v1: Point; v2: Point; score: number } | null;
  /** 同步得分:最佳与次佳对齐候选的互相关峰值之比(仅候选唯一时为 99);只做诊断,不参与成败判定。 */
  syncScore: number;
  error: DecodeErrorCode | null;
}

export interface DecodeResult {
  ok: boolean;
  digits?: string;
  payload?: WatermarkPayload;
  /** 高通 × 权重拉伸图。 */
  enhanced: PixelBuffer;
  /** 对齐后的砖格值图。 */
  folded: PixelBuffer;
  diagnostics: DecodeDiagnostics;
}

export type { WatermarkResolution, WatermarkResolvedUser } from "../adapter";

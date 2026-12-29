/**
 * 隐水印编码参数与覆盖层混合模式(纯数据,无编码实现):`@easy-enterprise/ui/watermark` 直接导出,不把编码器拉进首屏。
 */
import { AMPLITUDE, BAND_PERIOD, CELL_PX, CHANNEL_MIX, CHIP_LINES, GRID, HARDNESS, TEMPLATE_LINES, TEMPLATE_SHARE, TILE_PX } from "./constants";

/** 砖边长(格)与砖边长 CSS px。 */
export const CODEC_GRID: number = GRID;
export const CODEC_TILE_PX: number = TILE_PX;

export type CodecScheme = "light" | "dark";
export type ChannelMix = readonly [number, number, number];

export interface CodecStyle {
  /** 每格 CSS px。 */
  cellPx?: number;
  /** 调制深度(浅色方案,色阶,峰峰值;深色自动 × DARK_AMPLITUDE_RATIO)。 */
  amplitude?: number;
  /** 载波中心周期(CSS px)。 */
  band?: number;
}

/** 只给扫描 / 测试的调参项:通道权重、码片 / 模板线数、模板能量占比、限幅硬度。 */
export interface CodecTuning extends CodecStyle {
  mix?: ChannelMix;
  chipLines?: number;
  templateLines?: number;
  templateShare?: number;
  hardness?: number;
}

export type ResolvedStyle = Required<CodecTuning>;

export const DEFAULT_CODEC_STYLE: Required<CodecStyle> = { cellPx: CELL_PX, amplitude: AMPLITUDE, band: BAND_PERIOD };

const DEFAULT_TUNING = { mix: CHANNEL_MIX, chipLines: CHIP_LINES, templateLines: TEMPLATE_LINES, templateShare: TEMPLATE_SHARE, hardness: HARDNESS } as const;

/** 覆盖参数的安全范围:格边长 4–24 CSS px(再大砖的像素数失控),载波周期 3–32 px,深度 0–6 色阶(缺省是满足可见性门禁的值)。 */
export const CODEC_STYLE_LIMITS = { cellPx: [4, 24], amplitude: [0, 6], band: [3, 32] } as const;
const TUNING_LIMITS = { chipLines: [1, 24], templateLines: [4, 40], templateShare: [0.05, 0.95], hardness: [0.5, 30] } as const;

/** 编码参数并入缺省值(唯一的合并处):缺失 / undefined / 非有限数取缺省,其余夹到安全范围。 */
export function resolveCodecStyle(style?: CodecTuning): ResolvedStyle {
  return {
    cellPx: clampOr(style?.cellPx, CODEC_STYLE_LIMITS.cellPx, DEFAULT_CODEC_STYLE.cellPx),
    amplitude: clampOr(style?.amplitude, CODEC_STYLE_LIMITS.amplitude, DEFAULT_CODEC_STYLE.amplitude),
    band: clampOr(style?.band, CODEC_STYLE_LIMITS.band, DEFAULT_CODEC_STYLE.band),
    mix: normalizeMix(style?.mix),
    chipLines: Math.round(clampOr(style?.chipLines, TUNING_LIMITS.chipLines, DEFAULT_TUNING.chipLines)),
    templateLines: Math.round(clampOr(style?.templateLines, TUNING_LIMITS.templateLines, DEFAULT_TUNING.templateLines)),
    templateShare: clampOr(style?.templateShare, TUNING_LIMITS.templateShare, DEFAULT_TUNING.templateShare),
    hardness: clampOr(style?.hardness, TUNING_LIMITS.hardness, DEFAULT_TUNING.hardness),
  };
}

function clampOr(value: number | undefined, [lo, hi]: readonly [number, number], fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(hi, Math.max(lo, value)) : fallback;
}

/** 通道权重夹到 0–1 再按最大值归一;无效或全零取缺省(亮度)。 */
function normalizeMix(mix: ChannelMix | undefined): ChannelMix {
  if (!mix || mix.length !== 3 || !mix.every(Number.isFinite)) return DEFAULT_TUNING.mix;
  const clamped = mix.map((w) => Math.min(1, Math.max(0, w)));
  const peak = Math.max(...clamped);
  return peak > 0 ? [clamped[0]! / peak, clamped[1]! / peak, clamped[2]! / peak] : DEFAULT_TUNING.mix;
}

/**
 * 覆盖层的 CSS 混合模式:覆盖层是不透明像素,靠混合改页面颜色:
 * - 浅色 multiply:out = base · v / 255,v = 255 − P + s;
 * - 深色 screen:out = base + v · (255 − base) / 255,v = P + s。
 */
export const OVERLAY_BLEND: Record<CodecScheme, "multiply" | "screen"> = { light: "multiply", dark: "screen" };

/** 一个 8 位通道的混合结果(与浏览器的 multiply / screen 合成一致,取整到 0–255);仿真与可见性测试用它合成。 */
export function blendChannel(base: number, overlay: number, mode: "multiply" | "screen"): number {
  return Math.round(mode === "multiply" ? (base * overlay) / 255 : base + overlay - (base * overlay) / 255);
}

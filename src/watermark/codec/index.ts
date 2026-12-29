/**
 * 隐水印 v3 编解码(纯 TS,无 DOM / React,Worker 与 Node 都能跑):
 * 中性基座上的零均值带通频域模板(数据码片 × 格符号 + 傅里叶同步线,不透明像素经 multiply / screen 混合),
 * 解码端高通 → 谱找同步线 → 折叠互相关 → 匹配滤波 → Viterbi。纯参数(不含编码实现)在 `./style`。
 */
export { CODEC_GRID, CODEC_STYLE_LIMITS, CODEC_TILE_PX, DEFAULT_CODEC_STYLE, OVERLAY_BLEND, resolveCodecStyle } from "./style";
export type { CodecScheme, CodecStyle } from "./style";
export { fieldToRgba, renderOverlayTile, synthesizeField, tileDevicePx } from "./field";
export type { OverlayOptions, RgbaTile } from "./field";
export { decodeCapture } from "./decode";
export type { DecodeCaptureOptions } from "./decode";

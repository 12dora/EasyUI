/**
 * `@easy-enterprise/ui/watermark/decoder` — 管理员还原工具(懒加载入口):解码核 + `WatermarkDecoder` 界面。
 * 解码在 Web Worker 里跑(`runDecodeInWorker`,不可用时回退同线程);HMAC 由服务端 `resolve` 校验。
 */
export { decodeWatermarkImage } from "./decode-core";
export type { DecodeDiagnostics, DecodeErrorCode, DecodeResult, PixelBuffer } from "./decode-core";
export { runDecodeInWorker } from "./decode-worker";
export type { CornerQuad, DecodeOutcome, DecodePath, DecodeWorkerRequest, DecodeWorkerResponse, RunDecodeOptions } from "./decode-worker";
export { rectifyPerspective } from "./perspective";
export type { Point } from "./perspective";
export type { WatermarkResolution, WatermarkResolvedUser } from "./types";
export { WatermarkDecoder } from "./watermark-decoder";
export type { WatermarkDecoderProps } from "./watermark-decoder";
export { WATERMARK_DECODER_LABEL_CATALOG } from "./watermark-decoder-labels";
export type { WatermarkDecoderLabels } from "./watermark-decoder-labels";

/**
 * 解码核入口(Worker 与同线程回退共用):委托隐水印 v3 编解码的 `decodeCapture`。
 * `style` 只有陈列站实验室解非缺省参数(幅度 / 载波周期)的截图时传;生产与还原工具不传。
 */
import { decodeCapture } from "../codec/decode";
import type { CodecStyle } from "../codec/style";
import type { DecodeResult, PixelBuffer } from "./types";

export type { DecodeDiagnostics, DecodeErrorCode, DecodeResult, PixelBuffer } from "./types";

export function decodeWatermarkImage(imageData: PixelBuffer, options: { style?: CodecStyle } = {}): DecodeResult {
  return decodeCapture(imageData, { style: options.style });
}

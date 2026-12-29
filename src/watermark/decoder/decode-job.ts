/**
 * 一次解码作业(Worker 入口与同线程回退共用):可选四角矫正(长边封顶 `MAX_DECODE_EDGE`)→ 解码核。
 */
import { MAX_DECODE_EDGE } from "./constants";
import { decodeWatermarkImage } from "./decode-core";
import type { CornerQuad, DecodeOutcome } from "./decode-worker";
import { rectifiedSize, rectifyPerspective } from "./perspective";
import type { PixelBuffer } from "./types";

export function decodeWithCorners(imageData: PixelBuffer, corners?: CornerQuad): DecodeOutcome {
  if (!corners) return decodeWatermarkImage(imageData);
  const rectified = rectifyPerspective(imageData, corners, rectifiedSize(corners, MAX_DECODE_EDGE));
  return { ...decodeWatermarkImage(rectified), rectified };
}

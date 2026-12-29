/**
 * RGBA 双线性取样(四角矫正用)。
 */
import type { PixelBuffer } from "./types";

export function sampleRgba(image: PixelBuffer, x: number, y: number, channel: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(image.width - 1, Math.max(0, x0 + 1));
  const y1 = Math.min(image.height - 1, Math.max(0, y0 + 1));
  const sx0 = Math.min(image.width - 1, Math.max(0, x0));
  const sy0 = Math.min(image.height - 1, Math.max(0, y0));
  const fx = x - x0;
  const fy = y - y0;
  const top = lerp(at(image, sx0, sy0, channel), at(image, x1, sy0, channel), fx);
  return lerp(top, lerp(at(image, sx0, y1, channel), at(image, x1, y1, channel), fx), fy);
}

function at(image: PixelBuffer, x: number, y: number, channel: number): number {
  return image.data[(y * image.width + x) * 4 + channel] ?? 0;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * 四点透视矫正:管理员点屏幕四角 TL/TR/BR/BL,双线性重采样成矩形,再进解码管线。
 */
import { sampleRgba } from "./buffer";
import type { PixelBuffer, Point } from "./types";

export type { Point };

export function rectifyPerspective(
  image: PixelBuffer,
  corners: readonly [Point, Point, Point, Point],
  size?: { width: number; height: number },
): PixelBuffer {
  const { width, height } = size ?? rectifiedSize(corners);
  const h = homography(corners, [
    { x: 0, y: 0 },
    { x: width - 1, y: 0 },
    { x: width - 1, y: height - 1 },
    { x: 0, y: height - 1 },
  ]);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const src = applyH(h, x, y);
      const i = (y * width + x) * 4;
      data[i] = sampleRgba(image, src.x, src.y, 0);
      data[i + 1] = sampleRgba(image, src.x, src.y, 1);
      data[i + 2] = sampleRgba(image, src.x, src.y, 2);
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

/** 矫正输出的默认尺寸:四边平均长度;给了 `maxEdge` 时按比例把长边封顶。 */
export function rectifiedSize(corners: readonly [Point, Point, Point, Point], maxEdge = Infinity): { width: number; height: number } {
  const w = meanLen(corners[0], corners[1], corners[3], corners[2]) + 1;
  const h = meanLen(corners[0], corners[3], corners[1], corners[2]) + 1;
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

function meanLen(a: Point, b: Point, c: Point, d: Point): number {
  return (Math.hypot(a.x - b.x, a.y - b.y) + Math.hypot(c.x - d.x, c.y - d.y)) / 2;
}

function homography(src: readonly Point[], dst: readonly Point[]): number[] {
  const a: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = dst[i]!;
    const { x: u, y: v } = src[i]!;
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    a.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  return solveLinear(a, b);
}

function applyH(h: readonly number[], x: number, y: number): Point {
  const w = (h[6] ?? 0) * x + (h[7] ?? 0) * y + 1;
  return {
    x: ((h[0] ?? 0) * x + (h[1] ?? 0) * y + (h[2] ?? 0)) / w,
    y: ((h[3] ?? 0) * x + (h[4] ?? 0) * y + (h[5] ?? 0)) / w,
  };
}

function solveLinear(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i] ?? 0]);
  for (let col = 0; col < n; col++) {
    swapPivot(m, col);
    const diag = m[col]?.[col] ?? 0;
    if (Math.abs(diag) < 1e-12) return b.map(() => 0);
    eliminate(m, col);
  }
  return m.map((row) => row[n] ?? 0);
}

function swapPivot(m: number[][], col: number): void {
  let pivot = col;
  for (let row = col + 1; row < m.length; row++) {
    if (Math.abs(m[row]?.[col] ?? 0) > Math.abs(m[pivot]?.[col] ?? 0)) pivot = row;
  }
  const tmp = m[col]!;
  m[col] = m[pivot]!;
  m[pivot] = tmp;
}

/** 高斯-约当:主元行归一,再从其它行减去它的倍数(增广列一并处理)。 */
function eliminate(m: number[][], col: number): void {
  const pivot = m[col]!;
  scaleRow(pivot, col, pivot[col]!);
  for (let row = 0; row < m.length; row++) {
    if (row !== col) subtractRow(m[row]!, pivot, col);
  }
}

function scaleRow(row: number[], from: number, divisor: number): void {
  for (let j = from; j < row.length; j++) row[j] = row[j]! / divisor;
}

function subtractRow(row: number[], pivot: readonly number[], col: number): void {
  const factor = row[col]!;
  if (factor === 0) return;
  for (let j = col; j < row.length; j++) row[j] = row[j]! - factor * pivot[j]!;
}

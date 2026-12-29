/**
 * 单通道浮点平面:RGBA → 解码平面(按通道权重投影,长边封顶,面积平均缩小,不混叠)、盒式滤波。
 */
export interface Plane {
  width: number;
  height: number;
  data: Float32Array;
}

export interface RgbaImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/**
 * RGBA → 投影平面 Σ w_c·ch_c / Σ w_c²(信号恰好按编码时的通道权重出现在三个通道里,投影后幅度 = 单通道信号幅度);
 * 长边超过 `maxEdge` 时按面积平均缩小。
 */
export function capturePlane(image: RgbaImage, mix: readonly [number, number, number], maxEdge: number): Plane {
  const n = image.width * image.height;
  const plane = new Float32Array(n);
  const norm = 1 / (mix[0] * mix[0] + mix[1] * mix[1] + mix[2] * mix[2]);
  const [wr, wg, wb] = [mix[0] * norm, mix[1] * norm, mix[2] * norm];
  const src = image.data;
  for (let i = 0; i < n; i++) plane[i] = wr * src[i * 4]! + wg * src[i * 4 + 1]! + wb * src[i * 4 + 2]!;
  return shrinkPlane({ width: image.width, height: image.height, data: plane }, maxEdge);
}

/** 平面再缩到长边 ≤ maxEdge(面积平均)。 */
function shrinkPlane(plane: Plane, maxEdge: number): Plane {
  const edge = Math.max(plane.width, plane.height);
  if (edge <= maxEdge) return plane;
  const width = Math.max(1, Math.round((plane.width * maxEdge) / edge));
  const height = Math.max(1, Math.round((plane.height * maxEdge) / edge));
  return resizeArea(plane, width, height);
}

/** 面积平均缩小(目标不大于源);每个目标像素 = 它覆盖的源区域按覆盖比例加权平均。 */
function resizeArea(src: Plane, width: number, height: number): Plane {
  const rows = new Float32Array(width * src.height);
  const rx = src.width / width;
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < width; x++) rows[y * width + x] = boxAverage(src.data, { base: y * src.width, stride: 1 }, x * rx, (x + 1) * rx);
  }
  const out = new Float32Array(width * height);
  const ry = src.height / height;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) out[y * width + x] = boxAverage(rows, { base: x, stride: width }, y * ry, (y + 1) * ry);
  }
  return { width, height, data: out };
}

interface Line {
  base: number;
  stride: number;
}

function boxAverage(data: Float32Array, line: Line, start: number, end: number): number {
  const { base, stride } = line;
  let sum = 0;
  let weight = 0;
  for (let i = Math.floor(start); i < end; i++) {
    const w = Math.min(i + 1, end) - Math.max(i, start);
    if (w <= 0) continue;
    sum += data[base + i * stride]! * w;
    weight += w;
  }
  return weight > 0 ? sum / weight : 0;
}

/** 盒式均值(半径 r,边缘按实际样本数归一),可分离、前缀和实现。 */
export function boxMean(src: Float32Array, width: number, height: number, radius: number): Float32Array {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  for (let y = 0; y < height; y++) slide(src, tmp, { base: y * width, step: 1, n: width, radius });
  for (let x = 0; x < width; x++) slide(tmp, out, { base: x, step: width, n: height, radius });
  return out;
}

/** 盒式求和(不归一)。 */
export function boxSum(src: Float32Array, width: number, height: number, radius: number): Float32Array {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  for (let y = 0; y < height; y++) slide(src, tmp, { base: y * width, step: 1, n: width, radius, sum: true });
  for (let x = 0; x < width; x++) slide(tmp, out, { base: x, step: width, n: height, radius, sum: true });
  return out;
}

interface SlideJob {
  base: number;
  step: number;
  n: number;
  radius: number;
  sum?: boolean;
}

function slide(src: Float32Array, dst: Float32Array, job: SlideJob): void {
  const { base, step, n, radius } = job;
  let acc = 0;
  let count = 0;
  for (let i = 0; i < Math.min(n, radius); i++) {
    acc += src[base + i * step]!;
    count += 1;
  }
  for (let i = 0; i < n; i++) {
    const add = i + radius;
    if (add < n) {
      acc += src[base + add * step]!;
      count += 1;
    }
    const drop = i - radius - 1;
    if (drop >= 0) {
      acc -= src[base + drop * step]!;
      count -= 1;
    }
    dst[base + i * step] = job.sum ? acc : acc / count;
  }
}

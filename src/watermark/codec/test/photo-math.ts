/**
 * 拍屏仿真的几何与滤波:针孔相机看一块转了角度的屏幕平面 → 相机像素到屏幕像素的单应;可分离高斯模糊。
 */

/** 3×3 单应(行主序),相机像素 → 屏幕像素。 */
export type Homography = Float64Array;

interface CameraJob {
  screen: { width: number; height: number };
  width: number;
  height: number;
  params: { scale: number; keystoneX: number; keystoneY: number; rotation: number };
}

/**
 * 屏幕平面(中心为原点,单位 = 屏幕像素)绕 y 轴转 keystoneX°、绕 x 轴转 keystoneY°,相机焦距 = 1.2 × 画幅宽;
 * 再绕光轴转 rotation°,中心处比例 = scale。构造屏幕 → 相机的单应后求逆。
 */
export function homographyFromCamera(job: CameraJob): Homography {
  const { screen, width, height, params } = job;
  const f = 1.2 * width;
  const ax = (params.keystoneX * Math.PI) / 180;
  const ay = (params.keystoneY * Math.PI) / 180;
  const rz = (params.rotation * Math.PI) / 180;
  // 平面点 (X, Y, 0) 经旋转 Ry(ax)·Rx(ay) 后放在深度 D 处;D 使中心比例 = scale。
  const d = f / params.scale;
  const r = multiply3(rotY(ax), rotX(ay));
  // 投影:u = f·(r00 X + r01 Y)/(r20 X + r21 Y + D) …,再绕光轴转 rz,平移到画幅中心。
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  const p = new Float64Array([
    f * r[0]!, f * r[1]!, 0,
    f * r[3]!, f * r[4]!, 0,
    r[6]!, r[7]!, d,
  ]);
  const rot = new Float64Array([cz, -sz, width / 2, sz, cz, height / 2, 0, 0, 1]);
  const toCentre = new Float64Array([1, 0, -screen.width / 2, 0, 1, -screen.height / 2, 0, 0, 1]);
  const screenToCamera = multiply3(rot, multiply3(p, toCentre));
  return invert3(screenToCamera);
}

function rotY(a: number): Float64Array {
  return new Float64Array([Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)]);
}

function rotX(a: number): Float64Array {
  return new Float64Array([1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)]);
}

function multiply3(a: Float64Array, b: Float64Array): Float64Array {
  const out = new Float64Array(9);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) out[i * 3 + j] = a[i * 3]! * b[j]! + a[i * 3 + 1]! * b[3 + j]! + a[i * 3 + 2]! * b[6 + j]!;
  }
  return out;
}

function invert3(m: Float64Array): Float64Array {
  const [a, b, c, d, e, f, g, h, i] = m as unknown as number[];
  const A = e! * i! - f! * h!;
  const B = -(d! * i! - f! * g!);
  const C = d! * h! - e! * g!;
  const det = a! * A + b! * B + c! * C;
  return new Float64Array([
    A / det, -(b! * i! - c! * h!) / det, (b! * f! - c! * e!) / det,
    B / det, (a! * i! - c! * g!) / det, -(a! * f! - c! * d!) / det,
    C / det, -(a! * h! - b! * g!) / det, (a! * e! - b! * d!) / det,
  ]);
}

/** 可分离高斯模糊(原地),核半径 3σ;内部像素直接卷积,只有两端按实际权重归一。 */
export function gaussianBlur(plane: Float32Array, width: number, height: number, sigma: number): void {
  if (sigma <= 0) return;
  const radius = Math.max(1, Math.ceil(sigma * 3));
  const raw = Float32Array.from({ length: 2 * radius + 1 }, (_, k) => Math.exp(-((k - radius) ** 2) / (2 * sigma * sigma)));
  const total = raw.reduce((a, b) => a + b, 0);
  const kernel = raw.map((v) => v / total);
  const tmp = new Float32Array(plane.length);
  for (let y = 0; y < height; y++) convolveLine(plane, tmp, { base: y * width, step: 1, n: width, kernel });
  for (let x = 0; x < width; x++) convolveLine(tmp, plane, { base: x, step: width, n: height, kernel });
}

interface LineJob {
  base: number;
  step: number;
  n: number;
  /** 已归一的核。 */
  kernel: Float32Array;
}

function convolveLine(src: Float32Array, dst: Float32Array, job: LineJob): void {
  const { base, step, n, kernel } = job;
  const radius = (kernel.length - 1) / 2;
  for (let i = 0; i < n; i++) {
    const inside = i >= radius && i < n - radius;
    let sum = 0;
    let weight = 0;
    for (let k = -radius; k <= radius; k++) {
      const j = i + k;
      if (!inside && (j < 0 || j >= n)) continue;
      const w = kernel[k + radius]!;
      sum += src[base + j * step]! * w;
      weight += w;
    }
    dst[base + i * step] = inside ? sum : sum / weight;
  }
}

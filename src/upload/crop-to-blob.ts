/**
 * 把裁剪框(源图像素坐标,含旋转)画成图片 Blob:无依赖、可在任何入口用。
 *
 *   const blob = await cropToBlob(file, areaPixels, 90, { mime: "image/webp", maxBytes: 128 * 1024, maxWidth: 512 });
 *
 * - 坐标约定同 react-easy-crop 的 `croppedAreaPixels`:相对「旋转后图像的外接矩形」。
 * - 画布只开输出尺寸(按 `maxWidth` 与画布面积上限先缩再画),手机大图不会撑爆 Safari 的画布内存上限。
 * - 解码用 `createImageBitmap(..., { imageOrientation: "from-image" })`,EXIF 方向与 `<img>` 显示一致;
 *   不支持时退回 `<img>` 解码(浏览器缺省同样按 EXIF 摆正)。
 * - `maxBytes`:有损格式逐级降质量,仍超出再按实测字节估算缩小(每轮至少缩一档);到最小边仍超出则以 `CropOutputTooLargeError` 拒绝。
 *   整个过程复用同一块画布。
 */

/** 裁剪框(源图像素):相对旋转后外接矩形的左上角。 */
export interface CropArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CropOutput {
  /**
   * 输出格式,缺省 `image/jpeg`。浏览器编码不了该格式时按其实际产出(通常 PNG,返回 Blob 的 `type` 为准):
   * 例如 Safari / iOS WebView 不能编码 WebP,`image/webp` 会变成 PNG —— 无损格式不能降质量,只能缩小尺寸来满足 `maxBytes`,
   * 照片类图片会比别的浏览器小得多。照片为主的场景用 `image/jpeg`。
   */
  mime?: string;
  /** 字节上限;不给不限。 */
  maxBytes?: number;
  /** 输出宽度上限(像素,等比);不给只受画布面积上限约束。 */
  maxWidth?: number;
}

/** 可裁剪的源:文件 / Blob、图片地址、已解码的位图或 `<img>`。 */
export type CropSource = Blob | string | ImageBitmap | HTMLImageElement;

/** 压到最小尺寸仍超过 `maxBytes`。 */
export class CropOutputTooLargeError extends Error {
  constructor(readonly bytes: number, readonly maxBytes: number) {
    super(`crop-output-too-large: ${bytes} > ${maxBytes}`);
    this.name = "CropOutputTooLargeError";
  }
}

/** 画布面积上限(像素):iOS Safari 单块画布约 16.7M 像素,留余量。 */
export const MAX_CANVAS_AREA = 16_000_000;
/** 有损格式的质量阶梯。 */
export const QUALITY_STEPS = [0.92, 0.85, 0.75, 0.65, 0.55, 0.45] as const;
/** 质量用尽后每轮缩小:至少缩到 0.8,至多一次缩到 0.25(按边长);最小边 64px。 */
const SHRINK_STEP = 0.8;
const MAX_SHRINK_STEP = 0.25;
const MIN_SIDE = 64;

interface Size {
  width: number;
  height: number;
}

/** 旋转后的外接矩形尺寸。 */
export function rotatedSize({ width, height }: Size, rotation: number): Size {
  const rad = (rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  return { width: width * cos + height * sin, height: width * sin + height * cos };
}

/** 输出缩放比例(≤ 1):同时满足 `maxWidth` 与画布面积上限。 */
export function outputScale(area: Size, maxWidth?: number): number {
  const byWidth = maxWidth && maxWidth > 0 ? maxWidth / area.width : 1;
  const byArea = Math.sqrt(MAX_CANVAS_AREA / Math.max(1, area.width * area.height));
  return Math.min(1, byWidth, byArea);
}

export interface CropPlan {
  /** 输出画布尺寸(整数像素)。 */
  width: number;
  height: number;
  /** 源像素 → 输出像素的缩放。 */
  scale: number;
  /** 旋转后外接矩形。 */
  bounds: Size;
}

/** 纯计算:输出尺寸与绘制参数。`shrink` 为额外缩小倍数(满足字节上限时逐轮缩)。 */
export function planCrop(image: Size, area: CropArea, rotation: number, maxWidth?: number, shrink = 1): CropPlan {
  const scale = outputScale(area, maxWidth) * shrink;
  return {
    width: Math.max(1, Math.round(area.width * scale)),
    height: Math.max(1, Math.round(area.height * scale)),
    scale,
    bounds: rotatedSize(image, rotation),
  };
}

/** 有损格式才调质量;PNG 等无损格式只靠缩小。 */
export function isLossy(mime: string): boolean {
  return mime === "image/jpeg" || mime === "image/webp";
}

/** 一次编码:给定缩小倍数与质量,产出 Blob。 */
export type CropEncoder = (shrink: number, quality: number | undefined) => Promise<Blob>;

/**
 * 下一轮的缩小倍数:字节数大致与像素面积成正比,按 √(上限 / 实测) 一步估到位(留 5% 余量),
 * 夹在 [MAX_SHRINK_STEP, SHRINK_STEP] 之间 —— 每轮至少缩一档,也不会因一次估算失真缩得过头。
 */
export function nextShrink(shrink: number, size: number, maxBytes: number): number {
  const estimate = Math.sqrt(maxBytes / Math.max(1, size)) * 0.95;
  return shrink * Math.min(SHRINK_STEP, Math.max(MAX_SHRINK_STEP, estimate));
}

/** 一轮:按质量阶梯从高到低编码,返回满足上限的结果或本轮最后一次的字节数。 */
async function encodeRound(encode: CropEncoder, shrink: number, qualities: readonly (number | undefined)[], maxBytes: number | undefined): Promise<Blob | number> {
  let lastSize = 0;
  for (const quality of qualities) {
    const blob = await encode(shrink, quality);
    if (!maxBytes || blob.size <= maxBytes) return blob;
    lastSize = blob.size;
    // 浏览器不支持目标格式时退回 PNG,质量参数无效:直接进入缩小
    if (!isLossy(blob.type)) break;
  }
  return lastSize;
}

/**
 * 在字节上限内编码:先按质量阶梯(有损格式),仍超出则按实测字节估算缩小再从头试质量,直到最小边。
 * 纯流程(编码器注入),便于单测。
 */
export async function encodeWithinBudget(encode: CropEncoder, { mime, maxBytes, minSide }: { mime: string; maxBytes?: number; minSide: number }): Promise<Blob> {
  const qualities: (number | undefined)[] = isLossy(mime) ? [...QUALITY_STEPS] : [undefined];
  // 最小边到 MIN_SIDE 时对应的缩小倍数
  const floor = MIN_SIDE / Math.max(1, minSide);
  let shrink = 1;
  for (;;) {
    const result = await encodeRound(encode, shrink, qualities, maxBytes);
    if (result instanceof Blob) return result;
    if (shrink <= floor || !maxBytes) throw new CropOutputTooLargeError(result, maxBytes ?? 0);
    shrink = Math.max(floor, nextShrink(shrink, result, maxBytes));
  }
}

interface DrawCropOptions {
  /** 复用的画布:每次按 plan 重设尺寸(同时清空内容与变换)。 */
  canvas: HTMLCanvasElement;
  source: CanvasImageSource;
  /** 源图尺寸(已按 EXIF 摆正)。 */
  image: Size;
  area: CropArea;
  rotation: number;
  plan: CropPlan;
  /** 不透明格式(JPEG):先铺白底。 */
  opaque: boolean;
}

/** 画布绘制:平移到裁剪框 → 外接矩形中心旋转 → 画源图;画布只有输出尺寸。 */
function drawCrop({ canvas, source, image, area, rotation, plan, opaque }: DrawCropOptions): HTMLCanvasElement {
  canvas.width = plan.width;
  canvas.height = plan.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("crop-canvas-unavailable");
  // JPEG 无透明通道:先铺白,否则透明处变黑
  if (opaque) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, plan.width, plan.height);
  }
  ctx.imageSmoothingQuality = "high";
  ctx.scale(plan.width / area.width, plan.height / area.height);
  ctx.translate(-area.x, -area.y);
  ctx.translate(plan.bounds.width / 2, plan.bounds.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.translate(-image.width / 2, -image.height / 2);
  ctx.drawImage(source, 0, 0, image.width, image.height);
  return canvas;
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number | undefined): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("crop-encode-failed"))), mime, quality);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("crop-image-load-failed"));
    img.src = src;
  });
}

interface Decoded {
  source: CanvasImageSource;
  size: Size;
  release: () => void;
}

/** 解码 Blob:优先 createImageBitmap(按 EXIF 摆正),否则经对象 URL 走 `<img>`。 */
async function decodeBlob(blob: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
      return { source: bitmap, size: { width: bitmap.width, height: bitmap.height }, release: () => bitmap.close() };
    } catch {
      // 老 WebView 不认 options 或该格式:退回 <img>
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImageElement(url);
    return { source: img, size: { width: img.naturalWidth, height: img.naturalHeight }, release: () => undefined };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 统一解码各种源;地址先取回 Blob(同源或允许 CORS,否则画布被污染无法导出)。 */
async function decodeCropSource(image: CropSource): Promise<Decoded> {
  if (typeof image === "string") {
    const response = await fetch(image);
    if (!response.ok) throw new Error(`crop-image-load-failed: ${response.status}`);
    return decodeBlob(await response.blob());
  }
  if (image instanceof Blob) return decodeBlob(image);
  if (typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap) {
    return { source: image, size: { width: image.width, height: image.height }, release: () => undefined };
  }
  const img = image as HTMLImageElement;
  return { source: img, size: { width: img.naturalWidth, height: img.naturalHeight }, release: () => undefined };
}

/** 裁剪 + 旋转 + 缩放 + 编码(满足 `output.maxBytes`)。 */
export async function cropToBlob(image: CropSource, area: CropArea, rotation = 0, output: CropOutput = {}): Promise<Blob> {
  const mime = output.mime ?? "image/jpeg";
  const decoded = await decodeCropSource(image);
  try {
    const first = planCrop(decoded.size, area, rotation, output.maxWidth);
    const canvas = document.createElement("canvas");
    const encode: CropEncoder = (shrink, quality) => {
      const plan = planCrop(decoded.size, area, rotation, output.maxWidth, shrink);
      drawCrop({ canvas, source: decoded.source, image: decoded.size, area, rotation, plan, opaque: mime === "image/jpeg" });
      return canvasToBlob(canvas, mime, quality);
    };
    return await encodeWithinBudget(encode, { mime, maxBytes: output.maxBytes, minSide: Math.min(first.width, first.height) });
  } finally {
    decoded.release();
  }
}

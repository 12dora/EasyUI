/**
 * 浏览器侧图片 ↔ PixelBuffer:上传文件(先查文件头尺寸)解成像素、像素画进 canvas。
 * 只在客户端调用;没有 canvas 的环境抛错,由调用方显示「无法读取」。
 */
import { IMAGE_HEADER_BYTES, readImageSize, type ImageSize } from "./image-header";
import type { PixelBuffer } from "./types";

/** 源图长边上限:四角矫正取样用;直接解码用降到 `MAX_DECODE_EDGE` 的一份。 */
export const MAX_SOURCE_EDGE = 4096;
/** 文件头里的尺寸超过这么多像素直接拒收(不解码)。 */
export const MAX_SOURCE_PIXELS = 40_000_000;

/** 文件头声明的尺寸过大(> MAX_SOURCE_PIXELS);界面提示「图片过大」。 */
export class ImageTooLargeError extends Error {
  readonly code = "too_large";

  constructor(size: ImageSize) {
    super(`image too large: ${size.width}×${size.height}`);
    this.name = "ImageTooLargeError";
  }
}

export interface ImageSources {
  /** 长边 ≤ MAX_SOURCE_EDGE、EXIF 已转正:四角层显示与矫正取样。 */
  pixels: PixelBuffer;
  /** 同一次解码再降到长边 ≤ decodeEdge 的一份:直接解码与原图视图(不把 64 MiB 复制进 Worker)。 */
  decodePixels: PixelBuffer;
}

/**
 * 上传文件 → 两份像素。先读文件头尺寸,超过 MAX_SOURCE_PIXELS 抛 `ImageTooLargeError`(不解码);
 * 认得尺寸时让 `createImageBitmap` 直接解成长边 ≤ MAX_SOURCE_EDGE 的位图,只解一次,再从它画出解码用的一份。
 */
export async function fileToSources(file: Blob, decodeEdge: number): Promise<ImageSources> {
  const size = readImageSize(new Uint8Array(await file.slice(0, IMAGE_HEADER_BYTES).arrayBuffer()));
  if (size && size.width * size.height > MAX_SOURCE_PIXELS) throw new ImageTooLargeError(size);
  const bitmap = await decodeBitmap(file, size ? fitWithin(size, MAX_SOURCE_EDGE) : null);
  try {
    const pixels = drawScaled(bitmap, fitWithin(bitmap, MAX_SOURCE_EDGE));
    const target = fitWithin(bitmap, decodeEdge);
    const decodePixels = target.width === pixels.width && target.height === pixels.height ? pixels : drawScaled(bitmap, target);
    return { pixels, decodePixels };
  } finally {
    bitmap.close();
  }
}

/** 等比缩到长边 ≤ maxEdge(不放大)。 */
function fitWithin(size: ImageSize, maxEdge: number): ImageSize {
  const scale = Math.min(1, maxEdge / Math.max(size.width, size.height, 1));
  return { width: Math.max(1, Math.round(size.width * scale)), height: Math.max(1, Math.round(size.height * scale)) };
}

function drawScaled(bitmap: ImageBitmap, size: ImageSize): PixelBuffer {
  const ctx = makeContext(size.width, size.height);
  ctx.drawImage(bitmap, 0, 0, size.width, size.height);
  return { width: size.width, height: size.height, data: ctx.getImageData(0, 0, size.width, size.height).data };
}

/**
 * 按 EXIF 方向转正(`resize` 是转正后的尺寸,文件头读出的已换算方向):四角层与解码都画这份像素。
 * 旧引擎的 `imageOrientation` 只认 none / flipY、或不认 resize 选项,抛 TypeError:退回不带选项的解码。
 */
async function decodeBitmap(file: Blob, resize: ImageSize | null): Promise<ImageBitmap> {
  const options: ImageBitmapOptions = { imageOrientation: "from-image" };
  if (resize) Object.assign(options, { resizeWidth: resize.width, resizeHeight: resize.height, resizeQuality: "high" });
  try {
    return await createImageBitmap(file, options);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    return createImageBitmap(file);
  }
}

/** 把像素画进已有的 canvas(尺寸随像素)。 */
export function paintPixels(canvas: HTMLCanvasElement, pixels: PixelBuffer): void {
  canvas.width = pixels.width;
  canvas.height = pixels.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const image = ctx.createImageData(pixels.width, pixels.height);
  image.data.set(pixels.data);
  ctx.putImageData(image, 0, 0);
}

type AnyContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function makeContext(width: number, height: number): AnyContext {
  if (typeof OffscreenCanvas !== "undefined") {
    const offscreen = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
    if (offscreen) return offscreen;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("canvas_unavailable");
  return ctx;
}

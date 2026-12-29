/**
 * 仿真降质:裁剪、缩放、JPEG(sharp / mozjpeg,4:2:0 色度二次采样,和真实截图、聊天转发一致)。
 * sharp 按变量名动态加载,只在测试进程里用,类型由下面的最小接口描述(库里没有 Node 类型)。
 */
import type { Rgba } from "./screen";

interface SharpPipeline {
  jpeg(options: { quality: number; chromaSubsampling: string }): SharpPipeline;
  resize(width: number, height?: number, options?: { kernel?: string }): SharpPipeline;
  ensureAlpha(): SharpPipeline;
  raw(): SharpPipeline;
  toBuffer(options: { resolveWithObject: true }): Promise<{ data: Uint8Array; info: { width: number; height: number; channels: number } }>;
}

type SharpFactory = (input: Uint8Array, options?: { raw: { width: number; height: number; channels: number } }) => SharpPipeline;

let factory: SharpFactory | null = null;

async function sharp(): Promise<SharpFactory> {
  if (factory) return factory;
  const name = "sharp";
  const mod = (await import(/* @vite-ignore */ name)) as { default: SharpFactory };
  factory = mod.default;
  return factory;
}

async function toRgba(pipeline: SharpPipeline): Promise<Rgba> {
  const out = await pipeline.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: out.info.width, height: out.info.height, data: new Uint8ClampedArray(out.data.buffer, out.data.byteOffset, out.data.byteLength) };
}

function rawInput(img: Rgba): [Uint8Array, { raw: { width: number; height: number; channels: number } }] {
  return [new Uint8Array(img.data.buffer, img.data.byteOffset, img.data.byteLength), { raw: { width: img.width, height: img.height, channels: 4 } }];
}

/** JPEG 编码再解码(4:2:0)。 */
export async function jpeg(img: Rgba, quality: number): Promise<Rgba> {
  const make = await sharp();
  const encoded = await make(...rawInput(img)).jpeg({ quality, chromaSubsampling: "4:2:0" }).toBuffer({ resolveWithObject: true });
  return toRgba(make(encoded.data));
}

/** 缩放到指定宽度(等比,Lanczos,与聊天软件 / 系统缩略相近)。 */
export async function resizeWidth(img: Rgba, width: number): Promise<Rgba> {
  const make = await sharp();
  return toRgba(make(...rawInput(img)).resize(width, Math.round((img.height * width) / img.width), { kernel: "lanczos3" }));
}

export function crop(img: Rgba, rect: { x: number; y: number; width: number; height: number }): Rgba {
  const data = new Uint8ClampedArray(rect.width * rect.height * 4);
  for (let y = 0; y < rect.height; y++) {
    const src = ((rect.y + y) * img.width + rect.x) * 4;
    data.set(img.data.subarray(src, src + rect.width * 4), y * rect.width * 4);
  }
  return { width: rect.width, height: rect.height, data };
}

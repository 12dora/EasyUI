/**
 * 用户风险:几 MB 的 PNG 声明 30000×30000,全尺寸解码撑爆标签页;手机竖拍 JPEG(EXIF 方向 6)按横的尺寸缩放被拉变形。
 */
import { describe, expect, it } from "vitest";

import { readImageSize } from "./image-header";

function bytes(...parts: Array<number[] | string>): Uint8Array {
  const out: number[] = [];
  for (const part of parts) out.push(...(typeof part === "string" ? [...part].map((ch) => ch.charCodeAt(0)) : part));
  return Uint8Array.from(out);
}

const be32 = (v: number) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const be16 = (v: number) => [(v >>> 8) & 255, v & 255];
const le16 = (v: number) => [v & 255, (v >>> 8) & 255];

function png(width: number, height: number): Uint8Array {
  return bytes([0x89], "PNG", [13, 10, 26, 10], be32(13), "IHDR", be32(width), be32(height), [8, 6, 0, 0, 0]);
}

function jpeg(width: number, height: number, orientation?: number): Uint8Array {
  const exif = orientation
    ? [0xff, 0xe1, ...be16(2 + 6 + 8 + 2 + 12 + 4), ..."Exif\0\0".split("").map((c) => c.charCodeAt(0)), ..."MM".split("").map((c) => c.charCodeAt(0)), 0, 42, ...be32(8), ...be16(1), ...be16(0x0112), ...be16(3), ...be32(1), ...be16(orientation), 0, 0, 0, 0, 0, 0]
    : [];
  const app0 = [0xff, 0xe0, ...be16(16), ..."JFIF\0".split("").map((c) => c.charCodeAt(0)), 1, 1, 0, 0, 1, 0, 1, 0, 0];
  const sof = [0xff, 0xc2, ...be16(17), 8, ...be16(height), ...be16(width), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
  return Uint8Array.from([0xff, 0xd8, ...app0, ...exif, ...sof, 0xff, 0xda]);
}

describe("readImageSize", () => {
  it("PNG IHDR", () => {
    expect(readImageSize(png(30000, 30000))).toEqual({ width: 30000, height: 30000 });
  });

  it("JPEG SOFn(跳过 APP 段);EXIF 方向 ≥ 5 时宽高互换", () => {
    expect(readImageSize(jpeg(4032, 3024))).toEqual({ width: 4032, height: 3024 });
    expect(readImageSize(jpeg(4032, 3024, 6))).toEqual({ width: 3024, height: 4032 });
    expect(readImageSize(jpeg(4032, 3024, 3))).toEqual({ width: 4032, height: 3024 });
  });

  it("WebP VP8 / VP8L / VP8X 与 GIF", () => {
    const riff = (chunk: string, body: number[]) => bytes("RIFF", [0, 0, 0, 0], "WEBP", chunk, [0, 0, 0, 0], body);
    expect(readImageSize(riff("VP8 ", [0, 0, 0, 0x9d, 0x01, 0x2a, ...le16(1920), ...le16(1080)]))).toEqual({ width: 1920, height: 1080 });
    const w = 1919;
    const h = 1079;
    const bits = w | (h << 14);
    expect(readImageSize(riff("VP8L", [0x2f, bits & 255, (bits >>> 8) & 255, (bits >>> 16) & 255, (bits >>> 24) & 255]))).toEqual({ width: 1920, height: 1080 });
    expect(readImageSize(riff("VP8X", [0, 0, 0, 0, 0x7f, 0x07, 0x00, 0x37, 0x04, 0x00]))).toEqual({ width: 1920, height: 1080 });
    expect(readImageSize(bytes("GIF89a", le16(640), le16(480), [0, 0, 0, 0]))).toEqual({ width: 640, height: 480 });
  });

  it("认不出 / 截断的数据返回 null", () => {
    expect(readImageSize(bytes("BM", [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
    expect(readImageSize(new Uint8Array(3))).toBeNull();
    expect(readImageSize(jpeg(10, 10).slice(0, 12))).toBeNull();
  });
});

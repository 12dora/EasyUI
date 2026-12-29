// @vitest-environment happy-dom
/**
 * 用户风险:旧 WebView 不认 `imageOrientation: "from-image"`(抛 TypeError),每张图都报「无法读取」;
 * 声明巨幅尺寸的图片被全尺寸解码撑爆标签页;同一张图解两次。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { fileToSources, ImageTooLargeError, MAX_SOURCE_EDGE } from "./image-io";

function pngHeader(width: number, height: number): Uint8Array {
  const be32 = (v: number) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
  return Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, ...be32(width), ...be32(height), 8, 6, 0, 0, 0]);
}

function fakeBitmap(width: number, height: number) {
  return { width, height, close: vi.fn() };
}

const draws: Array<[number, number]> = [];

function stubCanvas() {
  draws.length = 0;
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      constructor(width: number, height: number) {
        draws.push([width, height]);
      }
      getContext() {
        return { drawImage: vi.fn(), getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) };
      }
    },
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fileToSources", () => {
  it("from-image / resize 选项抛 TypeError 时退回不带选项的解码", async () => {
    stubCanvas();
    const create = vi.fn(async (_file: Blob, options?: ImageBitmapOptions) => {
      if (options) throw new TypeError("The provided value 'from-image' is not a valid enum value");
      return fakeBitmap(2, 1);
    });
    vi.stubGlobal("createImageBitmap", create);
    const sources = await fileToSources(new Blob([pngHeader(2, 1)]), 2048);
    expect(sources.pixels).toMatchObject({ width: 2, height: 1 });
    expect(sources.decodePixels).toBe(sources.pixels);
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[1]).toHaveLength(1);
  });

  it("只解一次:按文件头尺寸让位图直接解成长边 4096,再画出 2048 的一份;其它错误照常抛出", async () => {
    stubCanvas();
    const create = vi.fn(async (_file: Blob, options?: ImageBitmapOptions) => fakeBitmap(options?.resizeWidth ?? 8000, options?.resizeHeight ?? 6000));
    vi.stubGlobal("createImageBitmap", create);
    const sources = await fileToSources(new Blob([pngHeader(8000, 4000)]), 2048);
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]![1]).toMatchObject({ imageOrientation: "from-image", resizeWidth: MAX_SOURCE_EDGE, resizeHeight: 2048 });
    expect(sources.pixels).toMatchObject({ width: 4096, height: 2048 });
    expect(sources.decodePixels).toMatchObject({ width: 2048, height: 1024 });
    expect(draws).toEqual([
      [4096, 2048],
      [2048, 1024],
    ]);
    vi.stubGlobal("createImageBitmap", vi.fn(async () => Promise.reject(new DOMException("bad", "InvalidStateError"))));
    await expect(fileToSources(new Blob([pngHeader(10, 10)]), 2048)).rejects.toThrow("bad");
  });

  it("文件头声明超过 4000 万像素:不解码,抛 ImageTooLargeError(too_large)", async () => {
    stubCanvas();
    const create = vi.fn();
    vi.stubGlobal("createImageBitmap", create);
    await expect(fileToSources(new Blob([pngHeader(30000, 30000)]), 2048)).rejects.toBeInstanceOf(ImageTooLargeError);
    await expect(fileToSources(new Blob([pngHeader(30000, 30000)]), 2048)).rejects.toMatchObject({ code: "too_large" });
    expect(create).not.toHaveBeenCalled();
  });
});

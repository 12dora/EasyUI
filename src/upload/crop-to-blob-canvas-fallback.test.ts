// @vitest-environment happy-dom
/**
 * 用户风险:手机上解码出的大位图不释放,连续裁几张就内存告急;老 WebView 不认 createImageBitmap 的参数时整个裁剪失败;图片地址取不到时没有错误。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cropToBlob } from "./crop-to-blob";
import { bitmapOf, callsNamed, canvasRecorder, cropSource as source, resetCropCanvasRecorder } from "./crop-to-blob-canvas-test-support";

beforeEach(() => {
  resetCropCanvasRecorder();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("cropToBlob 画布路径 — 退回与上限", () => {
  it("超出字节上限时多轮编码复用同一块画布", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn(async () => bitmapOf(1000, 1000)));
    canvasRecorder.outputType = "image/png";
    await expect(cropToBlob(source, { x: 0, y: 0, width: 1000, height: 1000 }, 0, { mime: "image/png", maxBytes: 1 })).rejects.toThrow("crop-output-too-large");
    expect(callsNamed("toBlob").length).toBeGreaterThan(1);
    expect(canvasRecorder.canvases.size).toBe(1);
  });

  it("createImageBitmap 失败时退回 <img>,对象 URL 用完即释放", async () => {
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async () => {
        throw new TypeError("options not supported");
      }),
    );
    class FakeImage {
      naturalWidth = 300;
      naturalHeight = 150;
      decoding = "";
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal("Image", FakeImage);
    await cropToBlob(source, { x: 0, y: 0, width: 300, height: 150 }, 0, { mime: "image/png" });
    expect(URL.createObjectURL).toHaveBeenCalledWith(source);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:crop-source");
    const draw = callsNamed("drawImage")[0];
    expect(draw?.[1]).toBeInstanceOf(FakeImage);
    expect(draw?.slice(2)).toEqual([0, 0, 300, 150]);
  });

  it("地址先 fetch 成 Blob;响应非 2xx 时报错", async () => {
    const fetched = new Blob([new Uint8Array(4)], { type: "image/png" });
    const decode = vi.fn(async () => bitmapOf(50, 50));
    vi.stubGlobal("createImageBitmap", decode);
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, blob: async () => fetched })));
    await cropToBlob("https://example.com/a.png", { x: 0, y: 0, width: 50, height: 50 });
    expect(decode).toHaveBeenCalledWith(fetched, { imageOrientation: "from-image" });

    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 404, blob: async () => fetched })));
    await expect(cropToBlob("https://example.com/missing.png", { x: 0, y: 0, width: 50, height: 50 })).rejects.toThrow("crop-image-load-failed: 404");
  });

  it("编码失败(画布导出 null)时位图照样 close", async () => {
    const bitmap = bitmapOf(10, 10);
    vi.stubGlobal("createImageBitmap", vi.fn(async () => bitmap));
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((callback: BlobCallback) => callback(null));
    await expect(cropToBlob(source, { x: 0, y: 0, width: 10, height: 10 })).rejects.toThrow("crop-encode-failed");
    expect(bitmap.close).toHaveBeenCalledTimes(1);
  });
});

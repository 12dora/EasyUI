// @vitest-environment happy-dom
/**
 * 用户风险:旋转 90° 后裁出来的是错位的区域;JPEG 透明处变黑。
 * happy-dom 没有真画布:记录 2D 上下文的调用序列,断言绘制参数。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cropToBlob } from "./crop-to-blob";
import { bitmapOf, callsNamed, canvasRecorder, cropSource as source, resetCropCanvasRecorder, transformCalls } from "./crop-to-blob-canvas-test-support";

beforeEach(() => {
  resetCropCanvasRecorder();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("cropToBlob 画布路径", () => {
  it("0°:缩放 → 平移到裁剪框 → 外接矩形中心 → 画整张源图;按 EXIF 解码,用完 close", async () => {
    const bitmap = bitmapOf(400, 300);
    const decode = vi.fn(async () => bitmap);
    vi.stubGlobal("createImageBitmap", decode);
    const blob = await cropToBlob(source, { x: 100, y: 50, width: 200, height: 100 }, 0, { mime: "image/png" });

    expect(decode).toHaveBeenCalledWith(source, { imageOrientation: "from-image" });
    expect(bitmap.close).toHaveBeenCalledTimes(1);
    expect(blob.type).toBe("image/png");
    expect(transformCalls()).toEqual([
      ["scale", 1, 1],
      ["translate", -100, -50],
      ["translate", 200, 150],
      ["rotate", 0],
      ["translate", -200, -150],
      ["drawImage", bitmap, 0, 0, 400, 300],
    ]);
    // PNG 有透明通道:不铺底
    expect(callsNamed("fillRect")).toEqual([]);
    expect(callsNamed("toBlob")[0]).toEqual(["toBlob", 200, 100, "image/png", undefined]);
  });

  it("90°:按旋转后外接矩形的中心旋转,区域原样传入;maxWidth 缩小体现在 scale 与画布尺寸上", async () => {
    const bitmap = bitmapOf(400, 200);
    vi.stubGlobal("createImageBitmap", vi.fn(async () => bitmap));
    await cropToBlob(source, { x: 0, y: 100, width: 200, height: 200 }, 90, { mime: "image/webp", maxWidth: 100 });

    const calls = transformCalls();
    expect(calls[0]).toEqual(["scale", 0.5, 0.5]);
    expect(calls[1]).toEqual(["translate", -0, -100]);
    // 外接矩形 200×400 的中心
    expect(calls[2]?.[1]).toBeCloseTo(100);
    expect(calls[2]?.[2]).toBeCloseTo(200);
    expect(calls[3]?.[1]).toBeCloseTo(Math.PI / 2);
    expect(calls[4]).toEqual(["translate", -200, -100]);
    expect(calls[5]).toEqual(["drawImage", bitmap, 0, 0, 400, 200]);
    expect(callsNamed("toBlob")[0]).toEqual(["toBlob", 100, 100, "image/webp", 0.92]);
  });

  it("JPEG 先铺白底再画", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn(async () => bitmapOf(100, 100)));
    await cropToBlob(source, { x: 0, y: 0, width: 100, height: 100 }, 0, { mime: "image/jpeg" });
    const fill = canvasRecorder.calls.findIndex((call) => call[0] === "fillRect");
    const draw = canvasRecorder.calls.findIndex((call) => call[0] === "drawImage");
    expect(callsNamed("fillStyle")).toEqual([["fillStyle", "#fff"]]);
    expect(canvasRecorder.calls[fill]).toEqual(["fillRect", 0, 0, 100, 100]);
    expect(fill).toBeLessThan(draw);
  });
});

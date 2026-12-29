/**
 * 用户风险:手机大图裁剪时画布超限导出空白;压不到上限的图被后端拒收却没有提示;
 * 旋转 90° 后裁出来的是错位的区域。
 */
import { describe, expect, it, vi } from "vitest";

import { CropOutputTooLargeError, encodeWithinBudget, isLossy, MAX_CANVAS_AREA, nextShrink, outputScale, planCrop, QUALITY_STEPS, rotatedSize, type CropEncoder } from "./crop-to-blob";

const blobOf = (size: number, type: string) => new Blob([new Uint8Array(size)], { type });

describe("rotatedSize", () => {
  it("0 / 180° 不变,90 / 270° 宽高互换", () => {
    expect(rotatedSize({ width: 400, height: 300 }, 0)).toEqual({ width: 400, height: 300 });
    const quarter = rotatedSize({ width: 400, height: 300 }, 90);
    expect(quarter.width).toBeCloseTo(300);
    expect(quarter.height).toBeCloseTo(400);
    const half = rotatedSize({ width: 400, height: 300 }, 180);
    expect(half.width).toBeCloseTo(400);
    expect(rotatedSize({ width: 400, height: 300 }, 270).width).toBeCloseTo(300);
  });

  it("45° 为外接矩形", () => {
    const size = rotatedSize({ width: 100, height: 100 }, 45);
    expect(size.width).toBeCloseTo(100 * Math.SQRT2);
  });
});

describe("outputScale / planCrop", () => {
  it("不放大:小图保持原尺寸", () => {
    expect(outputScale({ width: 200, height: 200 }, 512)).toBe(1);
    expect(planCrop({ width: 300, height: 300 }, { x: 10, y: 10, width: 200, height: 200 }, 0, 512)).toMatchObject({ width: 200, height: 200, scale: 1 });
  });

  it("按 maxWidth 等比缩小", () => {
    const plan = planCrop({ width: 4000, height: 3000 }, { x: 0, y: 0, width: 3200, height: 1800 }, 0, 1600);
    expect(plan.width).toBe(1600);
    expect(plan.height).toBe(900);
  });

  it("没有 maxWidth 时也不超过画布面积上限(Safari)", () => {
    const plan = planCrop({ width: 9000, height: 9000 }, { x: 0, y: 0, width: 9000, height: 9000 }, 0);
    expect(plan.width * plan.height).toBeLessThanOrEqual(MAX_CANVAS_AREA);
  });

  it("外接矩形随旋转;shrink 再缩", () => {
    const plan = planCrop({ width: 400, height: 200 }, { x: 0, y: 0, width: 200, height: 200 }, 90, undefined, 0.5);
    expect(plan.bounds.width).toBeCloseTo(200);
    expect(plan.bounds.height).toBeCloseTo(400);
    expect(plan.width).toBe(100);
  });
});

describe("encodeWithinBudget", () => {
  it("没有字节上限:一次编码即返回", async () => {
    const encode = vi.fn<CropEncoder>(async () => blobOf(10_000, "image/jpeg"));
    await encodeWithinBudget(encode, { mime: "image/jpeg", minSide: 500 });
    expect(encode).toHaveBeenCalledTimes(1);
    expect(encode).toHaveBeenCalledWith(1, QUALITY_STEPS[0]);
  });

  it("有损格式按质量阶梯降,满足即停", async () => {
    const encode = vi.fn<CropEncoder>(async (_shrink, quality) => blobOf(quality && quality > 0.7 ? 2000 : 900, "image/webp"));
    const blob = await encodeWithinBudget(encode, { mime: "image/webp", maxBytes: 1000, minSide: 500 });
    expect(blob.size).toBe(900);
    expect(encode.mock.calls.map(([, quality]) => quality)).toEqual([0.92, 0.85, 0.75, 0.65]);
  });

  it("质量用尽再按实测字节估算缩小,从最高质量重试", async () => {
    const encode = vi.fn<CropEncoder>(async (shrink) => blobOf(shrink < 1 ? 500 : 5000, "image/jpeg"));
    await encodeWithinBudget(encode, { mime: "image/jpeg", maxBytes: 1000, minSide: 500 });
    const [shrink, quality] = encode.mock.calls[QUALITY_STEPS.length] ?? [];
    // √(1000 / 5000) × 0.95 ≈ 0.425:一步估到位,不再 0.8 一档档试
    expect(shrink).toBeCloseTo(Math.sqrt(0.2) * 0.95);
    expect(quality).toBe(QUALITY_STEPS[0]);
    expect(encode).toHaveBeenCalledTimes(QUALITY_STEPS.length + 1);
  });

  it("PNG(或浏览器退回 PNG)不调质量,直接缩小", async () => {
    const encode = vi.fn<CropEncoder>(async (shrink) => blobOf(shrink < 0.5 ? 100 : 5000, "image/png"));
    await encodeWithinBudget(encode, { mime: "image/webp", maxBytes: 1000, minSide: 500 });
    expect(encode.mock.calls.map(([shrink]) => Number(shrink.toFixed(3)))).toEqual([1, 0.425]);
  });

  it("nextShrink:至少缩一档(0.8),至多一次缩到 0.25", () => {
    expect(nextShrink(1, 1100, 1000)).toBe(0.8);
    expect(nextShrink(1, 1_000_000, 1000)).toBe(0.25);
    expect(nextShrink(0.5, 4000, 1000)).toBeCloseTo(0.5 * 0.475);
  });

  it("估算会越过最小边时先试最小边一次,仍超出才拒绝", async () => {
    const encode = vi.fn<CropEncoder>(async () => blobOf(1_000_000, "image/png"));
    await expect(encodeWithinBudget(encode, { mime: "image/png", maxBytes: 1000, minSide: 128 })).rejects.toBeInstanceOf(CropOutputTooLargeError);
    expect(encode.mock.calls.map(([shrink]) => shrink)).toEqual([1, 0.5]);
  });

  it("到最小边仍超出:CropOutputTooLargeError", async () => {
    const encode: CropEncoder = async () => blobOf(5000, "image/png");
    await expect(encodeWithinBudget(encode, { mime: "image/png", maxBytes: 1000, minSide: 100 })).rejects.toBeInstanceOf(CropOutputTooLargeError);
  });

  it("isLossy 只认 JPEG / WebP", () => {
    expect(isLossy("image/jpeg")).toBe(true);
    expect(isLossy("image/webp")).toBe(true);
    expect(isLossy("image/png")).toBe(false);
  });
});

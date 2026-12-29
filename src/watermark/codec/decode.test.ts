import { describe, expect, it } from "vitest";

import { rectifiedSize, rectifyPerspective } from "../decoder/perspective";
import { decodeWatermarkImage } from "../decoder/decode-core";
import { SPECTRUM_MIN_Z, TILE_PX } from "./constants";
import { codecLayout } from "./layout";
import { observe } from "./observe";
import { capturePlane } from "./plane";
import { bestHypothesisZ, computeSpectrum, rotationAngles } from "./spectrum";
import { resolveCodecStyle } from "./style";
import { jpeg, resizeWidth } from "./test/degrade";
import { decodeCapture } from "./decode";
import { markedScreen, SIM_DIGITS } from "./test/matrix";
import type { Rgba } from "./test/screen";

/** 绕图像中心旋转(双线性,出界填白):拍屏轻微旋转的近似。 */
function rotate(img: Rgba, degrees: number): Rgba {
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const out = new Uint8ClampedArray(img.data.length).fill(255);
  const cx = img.width / 2;
  const cy = img.height / 2;
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const sx = cos * (x + 0.5 - cx) + sin * (y + 0.5 - cy) + cx - 0.5;
      const sy = -sin * (x + 0.5 - cx) + cos * (y + 0.5 - cy) + cy - 0.5;
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      if (x0 < 0 || y0 < 0 || x0 + 1 >= img.width || y0 + 1 >= img.height) continue;
      const fx = sx - x0;
      const fy = sy - y0;
      for (let c = 0; c < 3; c++) {
        const at = (px: number, py: number) => img.data[(py * img.width + px) * 4 + c]!;
        out[(y * img.width + x) * 4 + c] = at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy) + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy;
      }
    }
  }
  return { width: img.width, height: img.height, data: out };
}

describe("decodeCapture", () => {
  const screen = markedScreen({ scheme: "light", dpr: 1, width: 1280, height: 800 });

  it("解出数字串与载荷;解码核入口 decodeWatermarkImage 同一结果;诊断给出模板格矢量与命中谐波线", () => {
    const result = decodeWatermarkImage(screen);
    expect(result.ok).toBe(true);
    expect(result.digits).toBe(SIM_DIGITS);
    expect(result.payload).toMatchObject({ version: 1, siteId: 5, userWmId: 123456, minute: 424242 });
    expect(result.diagnostics.error).toBeNull();
    expect(result.diagnostics.stages).toEqual(expect.arrayContaining(["spectrum", "register", "crc"]));
    expect(result.folded.width).toBe(result.folded.height);
    // 按原分辨率(封顶 2048)解码
    expect(result.enhanced.width).toBe(1280);
    expect(result.diagnostics.processed.x).toBe(1280);
    const { lattice } = result.diagnostics;
    expect(lattice!.score).toBeGreaterThanOrEqual(8);
    expect(Math.hypot(lattice!.v1.x, lattice!.v1.y)).toBeCloseTo(TILE_PX, 0);
    expect(Math.hypot(lattice!.v2.x, lattice!.v2.y)).toBeCloseTo(TILE_PX, 0);
    expect(result.diagnostics.syncScore).toBeGreaterThan(1);
  });

  it("轻微旋转(拍屏近似,2°)仍能从谱里找到模板并解出", () => {
    const result = decodeCapture(rotate(screen, 2));
    expect(result.digits).toBe(SIM_DIGITS);
    const v1 = result.diagnostics.lattice!.v1;
    expect(Math.abs((Math.atan2(v1.y, v1.x) * 180) / Math.PI)).toBeGreaterThan(1.5);
  });

  it("转了 180° 的图(B 与 −B 的实谱相同):符号 + 的候选不过 CRC 后再试 −B,仍解出", () => {
    expect(decodeCapture(rotate(screen, 180)).digits).toBe(SIM_DIGITS);
  });

  it("四角矫正(perspective.ts)的输出可直接解:框一块转了 8° 的区域,矫正成 0.8 倍大小", () => {
    const angle = (8 * Math.PI) / 180;
    const at = (dx: number, dy: number) => ({ x: 640 + dx * Math.cos(angle) - dy * Math.sin(angle), y: 400 + dx * Math.sin(angle) + dy * Math.cos(angle) });
    const corners = [at(-450, -300), at(450, -300), at(450, 300), at(-450, 300)] as const;
    const size = rectifiedSize(corners);
    const rectified = rectifyPerspective(screen, corners, { width: Math.round(size.width * 0.8), height: Math.round(size.height * 0.8) });
    expect(decodeCapture(rectified).digits).toBe(SIM_DIGITS);
  });

  it("非缺省编码参数:按同一套 style 能解,按缺省参数解不出(模板线不在缺省位置)", () => {
    const style = { band: 12, amplitude: 1.6 };
    const custom = markedScreen({ scheme: "light", dpr: 1, width: 1280, height: 800, style });
    expect(decodeCapture(custom, { style }).digits).toBe(SIM_DIGITS);
    expect(decodeCapture(custom).ok).toBe(false);
  }, 30_000);

  it("图太小返回 too_small,没有水印返回 not ok(无模板线)", () => {
    expect(decodeCapture({ width: 40, height: 40, data: new Uint8ClampedArray(40 * 40 * 4) }).diagnostics.error).toBe("too_small");
    const blank = markedScreen({ scheme: "dark", dpr: 1, width: 640, height: 480 }, null);
    const result = decodeCapture(blank);
    expect(result.ok).toBe(false);
    expect(result.digits).toBeUndefined();
    expect(result.diagnostics.error).toBe("no_lattice");
    expect(result.diagnostics.lattice).toBeNull();
  });

  it("误报标定:没有水印的界面(浅 / 深、DPR 1 / 2、原图 / JPEG / 缩放)上,模板得分 z 远低于门槛(不旋转 + 扫 ±20° 两种假设集)", async () => {
    const style = resolveCodecStyle();
    const lines = codecLayout(style).template;
    let worst = 0;
    for (let k = 0; k < 6; k++) {
      const spec = { scheme: k % 2 ? "dark" : "light", dpr: k % 3 === 2 ? 2 : 1, width: 960, height: 600, seed: 300 + k } as const;
      const plain = markedScreen(spec, null);
      const capture = [plain, await jpeg(plain, 75), await resizeWidth(plain, 720)][k % 3]!;
      const spectrum = computeSpectrum(observe(capturePlane(capture, style.mix, 2048)));
      worst = Math.max(worst, bestHypothesisZ(spectrum, lines, [0]), bestHypothesisZ(spectrum, lines, rotationAngles(spectrum.size)));
    }
    expect(worst).toBeLessThan(SPECTRUM_MIN_Z - 1);
  }, 60_000);

  it("边界输入不抛错:64×20000 细长图、全白 / 全黑 1920×1080、缓冲区比宽高短、零尺寸", () => {
    const solid = (width: number, height: number, value: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4).fill(value) });
    expect(decodeCapture(solid(64, 20000, 255)).ok).toBe(false);
    for (const value of [255, 0]) {
      const result = decodeCapture(solid(1920, 1080, value));
      expect(result.ok).toBe(false);
      expect(["no_lattice", "no_signal"]).toContain(result.diagnostics.error);
    }
    expect(decodeCapture({ width: 800, height: 600, data: new Uint8ClampedArray(1000) }).ok).toBe(false);
    expect(decodeCapture({ width: 0, height: 0, data: new Uint8ClampedArray(0) }).diagnostics.error).toBe("too_small");
  }, 30_000);

  it("中止信号:已中止时抛 AbortError", () => {
    const controller = new AbortController();
    controller.abort();
    expect(() => decodeCapture(screen, { signal: controller.signal })).toThrow(/Abort/);
  });
});

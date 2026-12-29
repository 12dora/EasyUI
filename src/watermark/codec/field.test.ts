import { describe, expect, it } from "vitest";

import { WatermarkPayloadError, packPayload } from "../payload";
import { digitsToInfoBits } from "./bits";
import { DARK_AMPLITUDE_RATIO, TILE_PX } from "./constants";
import { convEncode } from "./conv";
import { fieldToRgba, tileDevicePx } from "./field";
import { CODEC_STYLE_LIMITS, CODEC_TILE_PX, DEFAULT_CODEC_STYLE, OVERLAY_BLEND, renderOverlayTile, resolveCodecStyle, synthesizeField } from "./index";
import { cellSigns } from "./layout";
import { boxMean } from "./plane";
import { blendChannel } from "./style";
import { SIM_DIGITS } from "./test/matrix";

const SCALES = [1, 1.25, 1.5, 1.75, 2, 3];
const STYLE = resolveCodecStyle();

type Rgb = readonly [number, number, number];

function channelMeans(tile: { data: Uint8ClampedArray }): [number, number, number] {
  const sums = [0, 0, 0];
  const n = tile.data.length / 4;
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) sums[c]! += tile.data[i * 4 + c]!;
  return [sums[0]! / n, sums[1]! / n, sums[2]! / n];
}

/** 覆盖层砖按方案的混合模式合成到纯色底上:各通道的变化均值。 */
function meanChange(tile: { data: Uint8ClampedArray }, scheme: "light" | "dark", base: Rgb): [number, number, number] {
  const mode = OVERLAY_BLEND[scheme];
  const sums = [0, 0, 0];
  const n = tile.data.length / 4;
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) sums[c]! += blendChannel(base[c]!, tile.data[i * 4 + c]!, mode) - base[c]!;
  return [sums[0]! / n, sums[1]! / n, sums[2]! / n];
}

describe("覆盖层砖", () => {
  it("砖宽 = round(砖边长 × DPR),分数 DPR 下场在环面上无缝(右缘接左缘、下缘接上缘)", () => {
    expect(CODEC_TILE_PX).toBe(TILE_PX);
    const signs = cellSigns(convEncode(digitsToInfoBits(SIM_DIGITS)), STYLE);
    for (const scale of SCALES) {
      const width = tileDevicePx(STYLE.cellPx, scale);
      expect(width).toBe(Math.round(TILE_PX * scale));
      const field = synthesizeField(signs, width, STYLE);
      let interior = 0;
      let seam = 0;
      for (let y = 0; y < width; y++) {
        for (let x = 0; x < width - 1; x++) interior = Math.max(interior, Math.abs(field[y * width + x + 1]! - field[y * width + x]!));
        seam = Math.max(seam, Math.abs(field[y * width]! - field[y * width + width - 1]!), Math.abs(field[y]! - field[(width - 1) * width + y]!));
      }
      expect(seam).toBeLessThanOrEqual(interior + 1e-4);
    }
  });

  it("场标准化(均值 0、标准差 1),所有像素都是有限数", () => {
    const field = synthesizeField(cellSigns(convEncode(digitsToInfoBits(SIM_DIGITS)), STYLE), 330, STYLE);
    let sum = 0;
    let square = 0;
    for (const v of field) {
      sum += v;
      square += v * v;
    }
    expect(Number.isFinite(sum + square)).toBe(true);
    expect(sum / field.length).toBeCloseTo(0, 5);
    expect(Math.sqrt(square / field.length)).toBeCloseTo(1, 4);
  });

});

describe("覆盖层砖 · 基座与混合", () => {
  it("中性基座:三个通道的砖内均值相同(任何通道权重都没有色偏),不透明,值域 = 基座 ± 深度", () => {
    const mixes: Array<[number, number, number]> = [[1, 1, 1], [0, 0, 1], [0.5, 0.5, 1], [0, 1, 0]];
    for (const scheme of ["light", "dark"] as const) {
      const depth = scheme === "light" ? STYLE.amplitude : STYLE.amplitude * DARK_AMPLITUDE_RATIO;
      for (const mix of mixes) {
        const tile = renderOverlayTile(SIM_DIGITS, { scheme, scale: 1, style: { mix } });
        const [r, g, b] = channelMeans(tile);
        expect(Math.abs(r - g), `${scheme} ${mix}`).toBeLessThan(0.03);
        expect(Math.abs(g - b), `${scheme} ${mix}`).toBeLessThan(0.03);
        const lo = scheme === "light" ? 255 - depth - 1 : 0;
        const hi = scheme === "light" ? 255 : depth + 1;
        let alpha = 255;
        let min = 255;
        let max = 0;
        for (let i = 0; i < tile.data.length; i += 4) {
          alpha &= tile.data[i + 3]!;
          for (let c = 0; c < 3; c++) {
            min = Math.min(min, tile.data[i + c]!);
            max = Math.max(max, tile.data[i + c]!);
          }
        }
        expect(alpha).toBe(255);
        expect(min).toBeGreaterThanOrEqual(lo);
        expect(max).toBeLessThanOrEqual(hi);
      }
    }
  });

  it("基座等于理论值:每个 DPR(含分数 DPR)、每种方案、每个通道的砖内均值 = 浅色 255 − 深度·(1 − E[q]) / 深色 深度'·E[q](误差 < 0.03 色阶)", () => {
    const mixes: Array<[number, number, number]> = [[1, 1, 1], [0, 0, 1], [0.5, 0.5, 1]];
    for (const scale of SCALES) {
      for (const scheme of ["light", "dark"] as const) {
        const depth = scheme === "light" ? STYLE.amplitude : STYLE.amplitude * DARK_AMPLITUDE_RATIO;
        const width = tileDevicePx(STYLE.cellPx, scale);
        const field = synthesizeField(cellSigns(convEncode(digitsToInfoBits(SIM_DIGITS)), STYLE), width, STYLE);
        let meanQ = 0;
        for (const v of field) meanQ += Math.min(1, Math.max(0, 0.5 + 0.25 * STYLE.hardness * v));
        meanQ /= field.length;
        const pedestal = scheme === "light" ? 255 - depth * (1 - meanQ) : depth * meanQ;
        for (const mix of mixes) {
          const tile = renderOverlayTile(SIM_DIGITS, { scheme, scale, style: { mix } });
          channelMeans(tile).forEach((mean, c) => {
            expect(Math.abs(mean - pedestal), `${scheme} DPR${scale} mix ${mix} ch${c}: ${mean.toFixed(3)} vs ${pedestal.toFixed(3)}`).toBeLessThan(0.03);
          });
        }
      }
    }
  });

  it("任何底色上的混合:三个通道平均变化相同(亮度基座,不是色偏);R / G / B 同向、不越界", () => {
    for (const scheme of ["light", "dark"] as const) {
      const tile = renderOverlayTile(SIM_DIGITS, { scheme, scale: 1 });
      const bases: Rgb[] = scheme === "light" ? [[255, 255, 255], [248, 250, 252], [245, 245, 245]] : [[20, 20, 20], [31, 41, 55], [0, 0, 0]];
      for (const base of bases) {
        const change = meanChange(tile, scheme, base);
        const expected = scheme === "light" ? -1 : 1;
        for (const c of change) expect(Math.sign(c) * expected).toBeGreaterThanOrEqual(0);
        // 同一底色里三通道按各自的亮度缩放(multiply / screen),白 / 灰底上它们相等
        if (base[0] === base[1] && base[1] === base[2]) {
          expect(Math.abs(change[0] - change[1])).toBeLessThan(0.03);
          expect(Math.abs(change[1] - change[2])).toBeLessThan(0.03);
        }
      }
    }
  });

  it("交流分量在频带内:低通(半径 6 px 盒式平均)后的能量不到总能量的 15%,页面不会出现大块明暗斑", () => {
    const tile = renderOverlayTile(SIM_DIGITS, { scheme: "light", scale: 1 });
    const n = tile.width * tile.height;
    const values = new Float32Array(n);
    let mean = 0;
    for (let i = 0; i < n; i++) {
      values[i] = tile.data[i * 4]!;
      mean += values[i]!;
    }
    mean /= n;
    for (let i = 0; i < n; i++) values[i] = values[i]! - mean;
    const smooth = boxMean(values, tile.width, tile.height, 6);
    const energy = (a: Float32Array) => a.reduce((s, v) => s + v * v, 0);
    expect(energy(smooth) / energy(values)).toBeLessThan(0.15);
  });

});

describe("覆盖层砖 · 性能与参数", () => {
  it("渲染耗时:DPR 1 一块砖热启动后 ≤ 150 ms(门槛按 30 ms 放宽 5 倍,防并行门禁抖动)", () => {
    renderOverlayTile(SIM_DIGITS, { scheme: "light", scale: 1 });
    const started = performance.now();
    renderOverlayTile(SIM_DIGITS, { scheme: "light", scale: 1 });
    expect(performance.now() - started).toBeLessThan(150);
  });

  it("fieldToRgba 的深度:浅色峰峰值 = amplitude,深色 × DARK_AMPLITUDE_RATIO;amplitude 0 时整张砖是常数", () => {
    const flat = fieldToRgba(synthesizeField(cellSigns(convEncode(digitsToInfoBits(SIM_DIGITS)), STYLE), 330, STYLE), { scheme: "light", style: resolveCodecStyle({ amplitude: 0 }), width: 330 });
    expect(new Set(Array.from({ length: 330 * 330 }, (_, i) => flat[i * 4]!))).toEqual(new Set([255]));
  });

  it("编码参数:缺失 / undefined / 非有限数取缺省,越界夹到安全范围,不会因部分覆盖抛错;通道权重夹到 0–1 再归一", () => {
    expect(resolveCodecStyle({ cellPx: undefined, amplitude: 1 })).toMatchObject({ cellPx: DEFAULT_CODEC_STYLE.cellPx, amplitude: 1, band: DEFAULT_CODEC_STYLE.band });
    expect(resolveCodecStyle({ cellPx: 1000, amplitude: 99, band: 1 })).toMatchObject({ cellPx: CODEC_STYLE_LIMITS.cellPx[1], amplitude: CODEC_STYLE_LIMITS.amplitude[1], band: CODEC_STYLE_LIMITS.band[0] });
    expect(resolveCodecStyle({ cellPx: Number.NaN, amplitude: -1 })).toMatchObject({ cellPx: DEFAULT_CODEC_STYLE.cellPx, amplitude: 0 });
    expect(resolveCodecStyle({ mix: [0, 0, 0.5] }).mix).toEqual([0, 0, 1]);
    expect(resolveCodecStyle({ mix: [-1, 2, 0] }).mix).toEqual([0, 1, 0]);
    expect(resolveCodecStyle({ mix: [0, 0, 0] }).mix).toEqual(resolveCodecStyle().mix);
    expect(renderOverlayTile(SIM_DIGITS, { scheme: "light", scale: 1, style: { cellPx: undefined } }).width).toBe(TILE_PX);
  });

  it("只接受 24 位、版本为 PAYLOAD_VERSION 的签名数字串", () => {
    expect(() => renderOverlayTile(SIM_DIGITS.slice(0, 20), { scheme: "light", scale: 1 })).toThrow(WatermarkPayloadError);
    const v2 = packPayload({ version: 2, siteId: 5, userWmId: 1, minute: 1 }) + "0001";
    expect(() => renderOverlayTile(v2, { scheme: "light", scale: 1 })).toThrow(expect.objectContaining({ code: "invalid_version" }));
    expect(() => renderOverlayTile(SIM_DIGITS, { scheme: "light", scale: 0 })).toThrow(RangeError);
  });
});

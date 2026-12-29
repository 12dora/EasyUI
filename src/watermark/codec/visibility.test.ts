/**
 * 隐水印可见性硬门禁(S-CIELAB,Zhang & Wandell 1996):缺省参数下,覆盖层的真实砖按浏览器的混合数学(浅色 multiply / 深色 screen,逐通道取整)
 * 叠在门禁背景上——#FFFFFF、#F8FAFC、#FFFFFF + 30% 类文字内容、#141414、#1F2937——再按 40 CSS px / 度(约 60 cm、96 dpi)滤波:
 * |平均 Δa*|、|平均 Δb*| ≤ 0.15(无色偏)、|平均 ΔL*| ≤ 0.6(中性基座)、ΔE P99 ≤ 0.8、最大 ≤ 1.2。
 * 高 DPI 笔记本(60 px / 度)与 DPR 2 的砖同样要过。
 */
import { describe, expect, it } from "vitest";

import { DEFAULT_CODEC_STYLE } from "./style";
import { PX_PER_DEGREE } from "./perceptual";
import { VISIBILITY_GATE, visibilityFailures } from "./visibility";
import { GATE_BACKGROUNDS, measureVisibility } from "./test/perceptual";

/** 历史单通道方案在同一套度量下的参考基线。 */
const V2 = { light: { meanB: 2.02, p99: 3.65, max: 3.77 }, dark: { meanB: -1.6, p99: 3.11, max: 3.21 } } as const;

describe("可见性门禁(缺省参数)", () => {
  it.each(GATE_BACKGROUNDS)("40 px/度:$name", (bg) => {
    const v = measureVisibility(bg, { pxPerDegree: PX_PER_DEGREE.desktop });
    expect(visibilityFailures(v)).toEqual([]);
    const reference = bg.scheme === "light" ? V2.light : V2.dark;
    expect(Math.abs(v.meanB)).toBeLessThan(Math.abs(reference.meanB) / 10);
    expect(v.p99).toBeLessThan(reference.p99 / 3);
  }, 60_000);

  it("60 px/度(高 DPI 笔记本):纯色白底与 #141414 同样过门禁", () => {
    for (const bg of [GATE_BACKGROUNDS[0]!, GATE_BACKGROUNDS[3]!]) {
      expect(visibilityFailures(measureVisibility(bg, { pxPerDegree: PX_PER_DEGREE.laptop })), bg.name).toEqual([]);
    }
  }, 60_000);

  it("DPR 2 的砖(设备像素减半了格的面积、量化噪声更细):白底与 #141414 过门禁", () => {
    for (const bg of [GATE_BACKGROUNDS[0]!, GATE_BACKGROUNDS[3]!]) {
      expect(visibilityFailures(measureVisibility(bg, { pxPerDegree: PX_PER_DEGREE.desktop, scale: 2 })), bg.name).toEqual([]);
    }
  }, 120_000);

  it("门禁是咬得住的:幅度放到上限(6 色阶)必须超出;缺省幅度不超过它", () => {
    const loud = measureVisibility(GATE_BACKGROUNDS[0]!, { style: { amplitude: 6 }, pxPerDegree: PX_PER_DEGREE.desktop });
    expect(visibilityFailures(loud).length).toBeGreaterThan(0);
    expect(DEFAULT_CODEC_STYLE.amplitude).toBeLessThan(6);
    expect(VISIBILITY_GATE.p99).toBeLessThan(loud.p99);
  }, 60_000);

  it("通道权重只改交流分量:蓝通道单独调制时基座仍中性(Δa*、Δb* 在门禁内)", () => {
    const v = measureVisibility(GATE_BACKGROUNDS[0]!, { style: { mix: [0, 0, 1] }, pxPerDegree: PX_PER_DEGREE.desktop });
    expect(Math.abs(v.meanA)).toBeLessThanOrEqual(VISIBILITY_GATE.tint);
    expect(Math.abs(v.meanB)).toBeLessThanOrEqual(VISIBILITY_GATE.tint);
  }, 60_000);
});

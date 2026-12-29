/**
 * 用户风险:图表色系和区分度测试都建立在 OKLCH 转换、色域内取色、ΔE 与色觉缺陷模拟上。
 * 这些基础函数一旦算错,色板和测试会一起错,而且错得很隐蔽 —— 所以先锁已知值与往返。
 */
import { describe, expect, it } from "vitest";

import { simulateCvd } from "./cvd";
import { deltaEOk, hexToOklch, hueDistance, linearToHex, hexToLinear, oklchToHex } from "./oklch";

describe("OKLCH", () => {
  it("已知值:白 L=1,黑 L=0,中灰无彩度;纯红色相约 29°", () => {
    expect(hexToOklch("#FFFFFF").L).toBeCloseTo(1, 3);
    expect(hexToOklch("#000000").L).toBeCloseTo(0, 3);
    expect(hexToOklch("#808080").C).toBeLessThan(0.001);
    const red = hexToOklch("#FF0000");
    expect(red.L).toBeCloseTo(0.628, 2);
    expect(red.C).toBeCloseTo(0.258, 2);
    expect(red.h).toBeCloseTo(29.2, 0);
  });

  it("hex → OKLCH → hex 往返不丢色(±1 通道由取整造成)", () => {
    for (const hex of ["#1B4CCA", "#7CA2FF", "#953714", "#0E6362", "#FF95B5", "#41434F"]) {
      expect(oklchToHex(hexToOklch(hex)), hex).toBe(hex);
    }
  });

  it("超出 sRGB 色域时降彩度而不是偏色相", () => {
    const wild = oklchToHex({ L: 0.6, C: 0.4, h: 200 });
    expect(wild).toMatch(/^#[0-9A-F]{6}$/);
    const back = hexToOklch(wild);
    expect(back.C).toBeLessThan(0.4);
    expect(hueDistance(back.h, 200)).toBeLessThan(6);
    expect(back.L).toBeCloseTo(0.6, 1);
  });

  it("明度越界按纯黑 / 纯白处理", () => {
    expect(oklchToHex({ L: 1.2, C: 0.1, h: 10 })).toBe("#FFFFFF");
    expect(oklchToHex({ L: -0.1, C: 0.1, h: 10 })).toBe("#000000");
  });

  it("线性 RGB 往返", () => {
    expect(linearToHex(hexToLinear("#12ABEF"))).toBe("#12ABEF");
  });

  it("ΔE OK:同色为 0,黑白为 1,对称", () => {
    expect(deltaEOk("#123456", "#123456")).toBe(0);
    expect(deltaEOk("#000000", "#FFFFFF")).toBeCloseTo(1, 3);
    expect(deltaEOk("#1B4CCA", "#C06E41")).toBeCloseTo(deltaEOk("#C06E41", "#1B4CCA"), 10);
  });

  it("色相角距取最短弧", () => {
    expect(hueDistance(10, 350)).toBe(20);
    expect(hueDistance(0, 180)).toBe(180);
    expect(hueDistance(90, 90)).toBe(0);
  });
});

describe("色觉缺陷模拟(Machado 2009,严重度 1.0)", () => {
  it("灰与黑白在任何类型下不变(±1)", () => {
    for (const kind of ["protan", "deutan", "tritan"] as const) {
      for (const hex of ["#000000", "#808080", "#FFFFFF"]) {
        expect(deltaEOk(simulateCvd(hex, kind), hex), `${kind} ${hex}`).toBeLessThan(0.01);
      }
    }
  });

  it("红绿混淆:protan / deutan 下纯红与纯绿拉近,tritan 下基本不变", () => {
    const normal = deltaEOk("#FF0000", "#00AA00");
    expect(deltaEOk(simulateCvd("#FF0000", "deutan"), simulateCvd("#00AA00", "deutan"))).toBeLessThan(normal * 0.6);
    expect(deltaEOk(simulateCvd("#FF0000", "protan"), simulateCvd("#00AA00", "protan"))).toBeLessThan(normal * 0.6);
    expect(deltaEOk(simulateCvd("#FF0000", "tritan"), "#FF0000")).toBeLessThan(0.1);
  });

  it("蓝黄混淆:tritan 下蓝与绿青拉近", () => {
    const normal = deltaEOk("#0000FF", "#00AAAA");
    expect(deltaEOk(simulateCvd("#0000FF", "tritan"), simulateCvd("#00AAAA", "tritan"))).toBeLessThan(normal);
  });
});

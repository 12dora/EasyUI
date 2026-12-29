/**
 * 用户风险:图表色系每个 主题 × 主色 × 明暗 都会真的被用户选到。任何一个组合里某个序列色太暗太重(整张图发闷)、线条对底色不足 3:1(线 / 点消失)、
 * 两个邻色看不出差别(饼图两片糊成一片,色弱用户尤其),或者热力 / 发散色阶的深浅顺序错乱,图表就读不对。
 * 这里对全矩阵逐项计算;深色模式的令牌单独成组(单独校准,不是浅色的反相)。
 *
 * 两档(`series` 面积档 / `seriesStrong` 线条档)的阈值与理由(ΔE = OKLab 欧氏距离;≈0.02 刚可察觉,≥0.08 是清楚的两种颜色):
 * - 面积档(柱 / 饼环片 / 面积 / 构成条)对 paper / paper-deep 只要求 ≥ 1.5:1(浅色,实测最差 1.60):面积靠白色分隔线、图例、tooltip 和直接标签读数,
 *   不靠对底色的对比;逼它们都过 3:1 是上一版「发闷发暗」的根因。浅色明度 0.65–0.84(实测 0.68–0.82;越浅彩度越低),深色明度 0.70–0.88(实测 0.74–0.86)、对底色 ≥ 4.5:1。
 * - 线条档(折线 / 点 / 小标记 / 序列色文字)对 paper / paper-deep ≥ 3:1(WCAG 非文字对比度,实测最差 3.12;深色 ≥ 4.5:1,实测最差 6.8,可承载数据标签),同色相(仅金色朝橙偏几度,
 *   避免压暗后落进橄榄 / 棕色),彩度保持干净(灰蓝除外)。第 1 色线条档 = 链接档。
 * - 面积档任意两色 ΔE ≥ 0.06(实测最差浅色 0.074 / 深色 0.067);相邻(含第 10 与第 1,饼图首尾相接)ΔE ≥ 0.08(实测最差浅色 0.084 / 深色 0.103),
 *   色弱模拟(protan / deutan / tritan)后 ≥ 0.025(实测最差浅色 0.043 / 深色 0.027;邻接图形之间有白色分隔线,约 JND 的 1.3 倍)。
 *   阈值比上一版(高彩度、浅色全部压到 3:1)的 0.08 / 0.028 略松或持平:色相集合换成「绿离开纯绿、紫只有一个、灰蓝压低彩度」之后,
 *   10 个舒适的浅色在色弱下可分度由明度差和排列兜底(排列穷举搜索,冷暖交替)。
 * - 线条档任意两色 ΔE ≥ 0.055(线条还有图例与端点标签作第二通道)。
 * - 色相集合:紫色带(285°–345°)里至多一个面积档颜色;必须有一个干净的金 / 琥珀(色相 75°–105°,浅色明度 ≥ 0.75);
 *   黄 / 橄榄色相(70°–130°)的面积档浅色明度 ≥ 0.75(更暗就是泥巴色),线条档不落在 82°–130°。
 * - 顺序色阶相邻档 ΔE ≥ 0.05,最浅档对底色 ΔE ≥ 0.04(热力格不会和空白混)。
 * - 发散色阶:最强档对底色 ≥ 3:1;强度随远离中值单调增;同强度的正 / 负 ΔE:第 1 档(淡)≥ 0.09、第 2、3 档 ≥ 0.15,
 *   色弱模拟后(第 2、3 档)≥ 0.08。
 */
import { describe, expect, it } from "vitest";

import { contrastRatio, mixHex } from "./color-math";
import { CVD_KINDS, simulateCvd } from "./cvd";
import { chartBaseHue, divergingPositiveHue, SERIES_ANCHORS, SERIES_ORDER } from "./chart-palette";
import { deltaEOk, hexToOklch, hueDistance } from "./oklch";
import { resolvePalette } from "./palette";
import { CHART_DIVERGING_TOKENS, CHART_SEQUENTIAL_TOKENS, CHART_SERIES_TOKENS, CHART_SOFT_TOKENS, CHART_STRONG_TOKENS, type Palette } from "./palette-types";
import { ACCENT_IDS, THEME_IDS, type AccentId, type ResolvedColorScheme } from "./types";

const MIN_FILL_CONTRAST = 1.5;
const MIN_STRONG_CONTRAST = 3;
const MIN_DARK_CONTRAST = 4.5;
const MIN_PAIR = 0.06;
const MIN_STRONG_PAIR = 0.055;
const MIN_ADJACENT = 0.08;
const MIN_ADJACENT_CVD = 0.025;
const MIN_SEQ_STEP = 0.05;
const MIN_SEQ_FIRST_VS_PAPER = 0.04;
const MIN_DIVERGING_PAIR = [0.09, 0.15, 0.15] as const;
const MIN_DIVERGING_PAIR_CVD = 0.08;
const FILL_LIGHTNESS = { light: [0.65, 0.84], dark: [0.7, 0.88] } as const;
const PURPLE_BAND = [285, 345] as const;
const GOLD_BAND = [75, 105] as const;
const MUDDY_FILL_BAND = [70, 130] as const;
const MUDDY_STRONG_BAND = [82, 130] as const;
const MIN_LIGHT_YELLOW_LIGHTNESS = 0.75;
const MIN_FILL_CHROMA = 0.085;

const SCHEMES: ResolvedColorScheme[] = ["light", "dark"];
const ACCENTS: (AccentId | null)[] = [null, ...ACCENT_IDS];

const series = (p: Palette) => CHART_SERIES_TOKENS.map((token) => p[token]);
const strong = (p: Palette) => CHART_STRONG_TOKENS.map((token) => p[token]);
const sequential = (p: Palette) => CHART_SEQUENTIAL_TOKENS.map((token) => p[token]);
const diverging = (p: Palette) => CHART_DIVERGING_TOKENS.map((token) => p[token]);
const between = (value: number, [lo, hi]: readonly [number, number]) => value >= lo && value <= hi;
/** 第 i 个序列色是不是灰蓝(低彩度,彩度 / 色相规则的例外)。 */
const isNeutral = (index: number) => SERIES_ANCHORS[SERIES_ORDER[index]].name === "slate";

/** 遍历全矩阵,收集不满足条件的组合。 */
function sweep(scheme: ResolvedColorScheme, check: (p: Palette, label: string) => string[]): string[] {
  const bad: string[] = [];
  for (const theme of THEME_IDS) {
    for (const accent of ACCENTS) {
      const label = `${theme}/${scheme}/${accent ?? "preset"}`;
      bad.push(...check(resolvePalette(theme, scheme, accent), label));
    }
  }
  return bad;
}

describe.each(SCHEMES)("图表色系 · %s · 面积档", (scheme) => {
  it("面积档 10 个:对 paper / paper-deep 的对比度 ≥ 1.5:1(深色 ≥ 4.5:1),明度落在舒适区间", () => {
    const floor = scheme === "light" ? MIN_FILL_CONTRAST : MIN_DARK_CONTRAST;
    const bad = sweep(scheme, (p, label) => {
      const out: string[] = [];
      series(p).forEach((hex, i) => {
        for (const bg of ["paper", "paperDeep"] as const) {
          const ratio = contrastRatio(hex, p[bg]);
          if (ratio < floor) out.push(`${label} chart${i + 1} on ${bg}: ${ratio.toFixed(2)}`);
        }
        const { L } = hexToOklch(hex);
        if (!between(L, FILL_LIGHTNESS[scheme])) out.push(`${label} chart${i + 1} 明度 ${L.toFixed(2)} 超出舒适区间`);
      });
      return out;
    });
    expect(bad).toEqual([]);
  });

  it("任意两个面积档 ΔE ≥ 0.06;相邻序列(含 10 → 1)ΔE ≥ 0.08", () => {
    const bad = sweep(scheme, (p, label) => {
      const c = series(p);
      const out: string[] = [];
      for (let i = 0; i < c.length; i += 1) {
        for (let j = i + 1; j < c.length; j += 1) {
          const d = deltaEOk(c[i], c[j]);
          if (d < MIN_PAIR) out.push(`${label} chart${i + 1}-chart${j + 1}: ${d.toFixed(3)}`);
        }
        const next = (i + 1) % c.length;
        const adjacent = deltaEOk(c[i], c[next]);
        if (adjacent < MIN_ADJACENT) out.push(`${label} adjacent chart${i + 1}-chart${next + 1}: ${adjacent.toFixed(3)}`);
      }
      return out;
    });
    expect(bad).toEqual([]);
  });

  it("相邻面积档(含 10 → 1)在 protan / deutan / tritan 模拟下 ΔE ≥ 0.025", () => {
    const bad = sweep(scheme, (p, label) => {
      const c = series(p);
      const out: string[] = [];
      c.forEach((hex, i) => {
        const next = (i + 1) % c.length;
        for (const kind of CVD_KINDS) {
          const d = deltaEOk(simulateCvd(hex, kind), simulateCvd(c[next], kind));
          if (d < MIN_ADJACENT_CVD) out.push(`${label} chart${i + 1}-chart${next + 1} ${kind}: ${d.toFixed(3)}`);
        }
      });
      return out;
    });
    expect(bad).toEqual([]);
  });
});

describe.each(SCHEMES)("图表色系 · %s · 线条档", (scheme) => {
  const floor = scheme === "light" ? MIN_STRONG_CONTRAST : MIN_DARK_CONTRAST;

  it("线条档 10 个:第 1 色 = 链接档;全部对 paper / paper-deep ≥ 3:1(深色 ≥ 4.5:1)", () => {
    const bad = sweep(scheme, (p, label) => {
      const out: string[] = [];
      if (p.chart1Strong !== p.amber) out.push(`${label} chart1Strong ≠ amber`);
      strong(p).forEach((hex, i) => {
        for (const bg of ["paper", "paperDeep"] as const) {
          const ratio = contrastRatio(hex, p[bg]);
          if (ratio < floor) out.push(`${label} chart${i + 1}Strong on ${bg}: ${ratio.toFixed(2)}`);
        }
      });
      return out;
    });
    expect(bad).toEqual([]);
  });

  it("线条档与面积档同色相(金色除外最多偏 4°),浅色更深 / 深色更亮或相等,彩度保持干净", () => {
    const bad = sweep(scheme, (p, label) => {
      const out: string[] = [];
      series(p).forEach((fill, i) => {
        if (i === 0) return;
        const f = hexToOklch(fill);
        const s = hexToOklch(strong(p)[i]);
        const gold = SERIES_ANCHORS[SERIES_ORDER[i]].name === "gold" && scheme === "light";
        if (hueDistance(f.h, s.h) > (gold ? 16 : 4)) out.push(`${label} chart${i + 1}: 线条档色相 ${s.h.toFixed(0)}° vs 面积档 ${f.h.toFixed(0)}°`);
        if (scheme === "light" ? s.L > f.L + 0.005 : s.L < f.L - 0.005) out.push(`${label} chart${i + 1}: 线条档明度方向不对`);
        if (s.C < (isNeutral(i) ? 0.02 : MIN_FILL_CHROMA)) out.push(`${label} chart${i + 1}Strong 彩度 ${s.C.toFixed(3)} 太低`);
      });
      return out;
    });
    expect(bad).toEqual([]);
  });

  it("线条档任意两色 ΔE ≥ 0.055", () => {
    const bad = sweep(scheme, (p, label) => {
      const c = strong(p);
      const out: string[] = [];
      for (let i = 0; i < c.length; i += 1) {
        for (let j = i + 1; j < c.length; j += 1) {
          const d = deltaEOk(c[i], c[j]);
          if (d < MIN_STRONG_PAIR) out.push(`${label} chart${i + 1}Strong-chart${j + 1}Strong: ${d.toFixed(3)}`);
        }
      }
      return out;
    });
    expect(bad).toEqual([]);
  });
});

describe.each(SCHEMES)("图表色系 · %s · 色相集合 / 浅底", (scheme) => {
  it("色相:面积档取自锚点(与主色最近的一个让位给蓝),彩度饱满(灰蓝除外),紫色带里至多一个,有一个干净的金", () => {
    const bad = sweep(scheme, (p, label) => {
      const out: string[] = [];
      const fills = series(p);
      let replaced = 0;
      fills.forEach((hex, k) => {
        if (k === 0) return;
        const o = hexToOklch(hex);
        const own = SERIES_ANCHORS[SERIES_ORDER[k]].hue;
        if (hueDistance(o.h, own) > 4) {
          replaced += 1;
          if (hueDistance(o.h, SERIES_ANCHORS[0].hue) > 4) out.push(`${label} chart${k + 1}: 色相 ${o.h.toFixed(0)}° 既不是锚点 ${own}° 也不是蓝`);
        }
        if (!isNeutral(k) && o.C < MIN_FILL_CHROMA) out.push(`${label} chart${k + 1} 彩度 ${o.C.toFixed(3)} 太低`);
      });
      if (chartBaseHue(p.chart1Strong).achromatic) {
        // 灰蓝锚点让位给蓝(两者色相只差 4° 以内,按彩度判断):灰蓝所在位置有彩色。
        const slot = SERIES_ORDER.findIndex((id) => SERIES_ANCHORS[id].name === "slate");
        if (hexToOklch(fills[slot]).C < MIN_FILL_CHROMA) out.push(`${label} 雅灰主色下灰蓝锚点没有让位给蓝`);
      } else if (replaced > 1) out.push(`${label} 让位的锚点数 ${replaced}`);
      const purples = fills.filter((hex) => between(hexToOklch(hex).h, PURPLE_BAND) && hexToOklch(hex).C > 0.05);
      if (purples.length > 1) out.push(`${label} 紫色带里有 ${purples.length} 个颜色`);
      const gold = fills.filter((hex) => between(hexToOklch(hex).h, GOLD_BAND) && hexToOklch(hex).L >= (scheme === "light" ? MIN_LIGHT_YELLOW_LIGHTNESS : 0.8));
      if (gold.length === 0) out.push(`${label} 没有干净的金 / 琥珀`);
      return out;
    });
    expect(bad).toEqual([]);
  });

  it("不落进泥巴区:黄 / 橄榄色相(70°–130°)的面积档浅色明度 ≥ 0.75;浅色线条档不在 82°–130°(压暗的黄会变橄榄;深色线条档不暗,不受限)", () => {
    const bad = sweep(scheme, (p, label) => {
      const out: string[] = [];
      series(p).forEach((hex, i) => {
        const { L, h, C } = hexToOklch(hex);
        if (scheme === "light" && C > 0.05 && between(h, MUDDY_FILL_BAND) && L < MIN_LIGHT_YELLOW_LIGHTNESS) out.push(`${label} chart${i + 1} 黄 / 橄榄色明度 ${L.toFixed(2)}`);
      });
      strong(p).slice(1).forEach((hex, i) => {
        const { h, C } = hexToOklch(hex);
        if (scheme === "light" && C > 0.05 && between(h, MUDDY_STRONG_BAND)) out.push(`${label} chart${i + 2}Strong 落在橄榄带 ${h.toFixed(0)}°`);
      });
      return out;
    });
    expect(bad).toEqual([]);
  });

  it("锚点本身:10 个互不重复,冷暖交替(绿 / 灰蓝可与任一侧相邻),排列是 0…9 的一个置换且第 1 个是主色", () => {
    expect(new Set(SERIES_ANCHORS.map((a) => a.hue)).size).toBe(10);
    expect([...SERIES_ORDER].sort((x, y) => x - y)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(SERIES_ORDER[0]).toBe(0);
    SERIES_ORDER.forEach((id, k) => {
      const a = SERIES_ANCHORS[id].temperature;
      const b = SERIES_ANCHORS[SERIES_ORDER[(k + 1) % 10]].temperature;
      if (a !== "mid" && b !== "mid") expect(a, `slot ${k + 1} → ${k + 2}`).not.toBe(b);
    });
    expect(SERIES_ANCHORS.filter((a) => between(a.hue, PURPLE_BAND)).length).toBeLessThanOrEqual(1);
    expect(SERIES_ANCHORS.filter((a) => between(a.hue, GOLD_BAND)).length).toBeGreaterThanOrEqual(1);
  });

  it("不借用状态色 / 语义色 / 灰:分类色、色阶都不等于任何 signal / evergreen / status-* / bond / plum / ink-soft 令牌", () => {
    const bad = sweep(scheme, (p, label) => {
      const reserved = new Set(
        [p.signal, p.signalInk, p.evergreen, p.evergreenInk, p.statusPending, p.statusPendingInk, p.statusActive, p.statusStop, p.statusDraft, p.statusArchive, p.bond, p.plum, p.plumInk, p.inkSoft, p.inkFaint].map((hex) => hex.toUpperCase()),
      );
      return [...series(p).slice(1), ...strong(p).slice(1), ...sequential(p), ...diverging(p)].filter((hex) => reserved.has(hex.toUpperCase())).map((hex) => `${label} ${hex}`);
    });
    expect(bad).toEqual([]);
  });

  it("浅底:实色(面积档叠在 paper 上),正文(--ink)压在上面 ≥ 4.5:1", () => {
    const bad = sweep(scheme, (p, label) => {
      const out: string[] = [];
      CHART_SOFT_TOKENS.forEach((token, i) => {
        const soft = p[token];
        if (!/^#[0-9A-F]{6}$/.test(soft)) out.push(`${label} ${token} 不是实色`);
        if (deltaEOk(soft, p.paper) < 0.01) out.push(`${label} ${token} 与 paper 无差别`);
        const ratio = contrastRatio(p.ink, soft);
        if (ratio < 4.5) out.push(`${label} ink on ${token}: ${ratio.toFixed(2)}`);
        if (soft !== mixHex(series(p)[i], p.paper, scheme === "light" ? 0.12 : 0.2)) out.push(`${label} ${token} 不是面积档叠在 paper 上`);
      });
      return out;
    });
    expect(bad).toEqual([]);
  });
});

describe.each(SCHEMES)("图表色系 · %s · 顺序色阶", (scheme) => {
  it("顺序色阶 7 档:明度严格单调(浅色由浅到深,深色由暗到亮),相邻档可分,最强档对底色 ≥ 3:1", () => {
    const bad = sweep(scheme, (p, label) => {
      const q = sequential(p);
      const lightness = q.map((hex) => hexToOklch(hex).L);
      const out: string[] = [];
      for (let i = 0; i < 6; i += 1) {
        const delta = scheme === "light" ? lightness[i] - lightness[i + 1] : lightness[i + 1] - lightness[i];
        if (delta <= 0) out.push(`${label} seq${i + 1}→${i + 2} 明度不单调`);
        const step = deltaEOk(q[i], q[i + 1]);
        if (step < MIN_SEQ_STEP) out.push(`${label} seq${i + 1}-${i + 2}: ${step.toFixed(3)}`);
      }
      if (contrastRatio(q[6], p.paper) < MIN_STRONG_CONTRAST) out.push(`${label} seq7 对 paper ${contrastRatio(q[6], p.paper).toFixed(2)}`);
      if (deltaEOk(q[0], p.paper) < MIN_SEQ_FIRST_VS_PAPER) out.push(`${label} seq1 与 paper ΔE ${deltaEOk(q[0], p.paper).toFixed(3)}`);
      return out;
    });
    expect(bad).toEqual([]);
  });

  it("顺序色阶单色相(= 主色色相;雅灰近似无彩色)", () => {
    const bad = sweep(scheme, (p, label) => {
      const { hue, achromatic } = chartBaseHue(p.chart1Strong);
      if (achromatic) return sequential(p).filter((hex) => hexToOklch(hex).C > 0.025).map((hex) => `${label} 雅灰色阶彩度过高 ${hex}`);
      // 最浅两档彩度极低、hex 取整会让色相漂移,只核对其余档。
      return sequential(p).slice(2).filter((hex) => hueDistance(hexToOklch(hex).h, hue) > 8).map((hex) => `${label} ${hex} 偏离色相`);
    });
    expect(bad).toEqual([]);
  });

});

describe.each(SCHEMES)("图表色系 · %s · 发散色阶", (scheme) => {
  it("发散色阶:负向暖色、正向非暖色;中值近中性;强度随远离中值单调增;最强档对底色 ≥ 3:1", () => {
    const bad = sweep(scheme, (p, label) => {
      const [n3, n2, n1, mid, p1, p2, p3] = diverging(p);
      const out: string[] = [];
      for (const hex of [n3, n2, n1]) {
        const hue = hexToOklch(hex).h;
        if (hue < 10 || hue > 70) out.push(`${label} 负向 ${hex} 不是暖色(h=${hue.toFixed(0)})`);
      }
      if (hueDistance(hexToOklch(p3).h, 40) < 100) out.push(`${label} 正向 ${p3} 与负向色相太近`);
      if (hexToOklch(mid).C > 0.02) out.push(`${label} 中值不中性`);
      for (const side of [[n1, n2, n3], [p1, p2, p3]]) {
        const fromMid = [mid, ...side].map((hex) => deltaEOk(hex, mid));
        if (!(fromMid[1] < fromMid[2] && fromMid[2] < fromMid[3])) out.push(`${label} 强度不单调 ${side.join(",")}`);
        const edge = Math.min(contrastRatio(side[2], p.paper), contrastRatio(side[2], p.paperDeep));
        if (edge < MIN_STRONG_CONTRAST) out.push(`${label} 最强档对底色 ${edge.toFixed(2)}`);
      }
      return out;
    });
    expect(bad).toEqual([]);
  });

  it("发散色阶:同强度正 / 负可分(第 1 档 ≥ 0.09,第 2、3 档 ≥ 0.15),色弱模拟后(第 2、3 档)≥ 0.08", () => {
    const bad = sweep(scheme, (p, label) => {
      const [n3, n2, n1, , p1, p2, p3] = diverging(p);
      const out: string[] = [];
      [[n1, p1], [n2, p2], [n3, p3]].forEach(([a, b], level) => {
        const d = deltaEOk(a, b);
        if (d < MIN_DIVERGING_PAIR[level]) out.push(`${label} ${a}/${b}: ${d.toFixed(3)}`);
      });
      for (const [a, b] of [[n2, p2], [n3, p3]]) {
        for (const kind of CVD_KINDS) {
          const d = deltaEOk(simulateCvd(a, kind), simulateCvd(b, kind));
          if (d < MIN_DIVERGING_PAIR_CVD) out.push(`${label} ${kind} ${a}/${b}: ${d.toFixed(3)}`);
        }
      }
      return out;
    });
    expect(bad).toEqual([]);
  });
});

describe("图表色系 · 深色单独校准", () => {
  it("深色面积档整体比浅色亮(不是浅色的原样沿用),且不超出深色底的刺眼范围", () => {
    for (const theme of THEME_IDS) {
      for (const accent of ACCENTS) {
        const light = series(resolvePalette(theme, "light", accent)).map((hex) => hexToOklch(hex).L);
        const dark = series(resolvePalette(theme, "dark", accent)).map((hex) => hexToOklch(hex).L);
        const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
        expect(mean(dark), `${theme}/${accent}`).toBeGreaterThan(mean(light) + 0.03);
        expect(Math.max(...dark), `${theme}/${accent}`).toBeLessThan(0.88);
      }
    }
  });

  it("深色顺序色阶方向与浅色相反(最浅档在浅色下、最暗档在深色下 = 最弱档)", () => {
    const light = sequential(resolvePalette("navy", "light", "sky")).map((hex) => hexToOklch(hex).L);
    const dark = sequential(resolvePalette("navy", "dark", "sky")).map((hex) => hexToOklch(hex).L);
    expect(light[0]).toBeGreaterThan(light[6]);
    expect(dark[0]).toBeLessThan(dark[6]);
  });
});

describe("图表色系 · 主色规则", () => {
  it("只随主色 × 明暗变化:同主色的所有主题给出同一套(预设只贡献默认主色)", () => {
    for (const scheme of SCHEMES) {
      for (const accent of ACCENT_IDS) {
        const base = resolvePalette("navy", scheme, accent);
        for (const theme of THEME_IDS) {
          const p = resolvePalette(theme, scheme, accent);
          for (const token of [...CHART_SERIES_TOKENS, ...CHART_STRONG_TOKENS, ...CHART_SOFT_TOKENS, ...CHART_SEQUENTIAL_TOKENS, ...CHART_DIVERGING_TOKENS]) {
            expect(p[token], `${theme}/${scheme}/${accent}/${token}`).toBe(base[token]);
          }
        }
      }
    }
  });

  it("不同主色给出不同色系(第 1 色面积档 / 线条档与顺序色阶随主色)", () => {
    const firsts = ACCENT_IDS.map((accent) => resolvePalette("navy", "light", accent).chart1Strong);
    expect(new Set(firsts).size).toBe(ACCENT_IDS.length);
    expect(new Set(ACCENT_IDS.map((accent) => resolvePalette("navy", "light", accent).chart1Strong)).size).toBe(ACCENT_IDS.length);
    const seq = ACCENT_IDS.map((accent) => resolvePalette("navy", "light", accent).chartSeq6);
    expect(new Set(seq).size).toBe(ACCENT_IDS.length);
  });

  it("雅灰(无彩色)主色:链接档是灰,第 1 色面积档是灰蓝(262°);灰蓝锚点让位给蓝;发散正向用蓝", () => {
    const p = resolvePalette("navy", "light", "gray");
    expect(chartBaseHue(p.chart1Strong)).toEqual({ hue: 262, achromatic: true });
    expect(hexToOklch(p.chart1Strong).C).toBeLessThan(0.04);
    const first = hexToOklch(p.chart1);
    expect(first.C).toBeLessThan(0.06);
    expect(hueDistance(first.h, 262)).toBeLessThan(4);
    expect(hexToOklch(p.chart2).C).toBeGreaterThan(0.08);
    expect(divergingPositiveHue(p.chart1Strong)).toBe(250);
  });

  it("发散正向:冷色主色沿用主色色相,暖 / 绿主色改用蓝", () => {
    const hue = (accent: AccentId) => divergingPositiveHue(resolvePalette("navy", "light", accent).chart1Strong);
    expect(hue("indigo")).toBeCloseTo(hexToOklch(resolvePalette("navy", "light", "indigo").chart1Strong).h, 5);
    expect(hue("jade")).toBeCloseTo(hexToOklch(resolvePalette("navy", "light", "jade").chart1Strong).h, 5);
    for (const accent of ["orange", "rouge", "forest"] as const) expect(hue(accent), accent).toBe(250);
  });
});

describe("导航选中令牌", () => {
  it("--nav-active = 链接档;--nav-active-soft 是它叠在 paper 上的实色浅底,且随主色变化", () => {
    const softs = new Set<string>();
    for (const scheme of SCHEMES) {
      for (const accent of ACCENT_IDS) {
        const p = resolvePalette("navy", scheme, accent);
        expect(p.navActive).toBe(p.amber);
        expect(p.navActiveSoft).toBe(mixHex(p.navActive, p.paper, scheme === "light" ? 0.08 : 0.14));
        expect(deltaEOk(p.navActiveSoft, p.paper), `${scheme}/${accent}`).toBeGreaterThan(0.01);
        softs.add(`${scheme}/${p.navActiveSoft}`);
      }
    }
    // 九个主色 × 两种明暗 = 18 个浅底各不相同(旧的 action-soft 在各主题下几乎同一种浅灰)。
    expect(softs.size).toBe(18);
  });
});

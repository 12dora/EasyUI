/**
 * 图表色系(`--chart-*`):由主色链接档(`--amber`)与底面推出,随 主色 × 明暗 变化(与预设无关)。
 *
 * - 分类序列色 10 个,**两档**,色相相同:
 *   - 面积档 `--chart-N`(`series`):柱 / 饼环片 / 面积 / 构成条。舒适、偏浅、彩度适中(越浅彩度越低),OKLCH 明度浅色约 0.65–0.83、
 *     深色约 0.74–0.86。对底面只要求 ≥ 1.5:1 —— 面积靠白色分隔线、图例、tooltip 和直接标签读数,不靠与底色的对比。
 *   - 线条档 `--chart-N-strong`(`seriesStrong`):折线 / 点 / 小标记 / 迷你图描边 / 用序列色写的图表文字。同色相,浅色下压低明度(深色下抬高)
 *     直到对 paper 与 paper-deep ≥ 3:1(深色 ≥ 4.5:1,可承载数据标签),彩度保持干净;金色 / 橙色的线条档色相朝橙红偏几度,避免落进橄榄 / 棕色带。
 *   - 浅底 `--chart-N-soft`:面积档叠在 paper 上 12%(深色 20%)的实色。
 * - 10 个色相锚点(`SERIES_ANCHORS`,按默认分配顺序;冷暖交替、绿与灰蓝可与任一侧相邻):主色蓝(第 1 色 = 主色色相的面积档,线条档 = 链接档本身)、橙、青绿、
 *   干净的浅金、紫(**唯一**的紫)、黄绿、玫瑰粉、天蓝、珊瑚红、一个安静的灰蓝。参考:AntV G2 5、Tableau 10、Observable 10;Datawrapper 的配色规则
 *   (浅色降彩度、深色补彩度、不用霓虹、绿偏离纯绿、相邻明度错开)。
 * - 主色色相不是蓝时:第 1 色取主色色相,面积档下与它(ΔE)最近的那个锚点让位给「蓝」锚点(蓝色不会因为换主色而丢失)。无彩色主色(雅灰)第 1 色是灰蓝,
 *   让位的是灰蓝锚点(第 10 色)。排列 `SERIES_ORDER` 对 9 个主色 × 明暗穷举得到,约束:冷暖交替,相邻(含 10 → 1)面积档 ΔE 与色弱模拟 ΔE 的最差值最大。
 * - 顺序色阶 7 档:主色色相单色相,明度等距;浅色下浅 → 深,深色下暗 → 亮(序号越大越醒目)。
 * - 发散色阶 3 + 中值 + 3:负向 = 珊瑚红色相;正向取主色色相,主色落在暖 / 绿 / 洋红 / 无彩色区时改用蓝,保证与暖色在色弱模拟下仍可分。
 * - 成功 / 警告 / 危险只属于有语义的序列,沿用状态色令牌,不进本色系。
 */
import { contrastRatio, mix } from "./color-math";
import { deltaEOk, hexToOklch, oklchToHex } from "./oklch";
import type { ChartPaletteToken } from "./palette-types";
import { CHART_DIVERGING_TOKENS, CHART_SEQUENTIAL_TOKENS, CHART_SERIES_TOKENS, CHART_SOFT_TOKENS, CHART_STRONG_TOKENS } from "./palette-types";
import type { ResolvedColorScheme } from "./types";

/** 链接档彩度低于它视为无彩色主色(雅灰):第 1 色改用灰蓝。 */
const ACHROMATIC_CHROMA = 0.04;
/** 无彩色主色的色相(灰蓝,也是发散正向的冷色回退)。 */
const FALLBACK_HUE = 262;
/** 无彩色主色的第 1 色彩度。 */
const ACHROMATIC_SLOT_CHROMA = 0.045;
/** 第 1 色彩度下限(链接档彩度很低的主色,如松石绿 / 森林绿,面积档仍要有颜色)。 */
const SLOT_CHROMA_FLOOR = 0.1;
/** 发散正向沿用主色色相的区间(青 → 蓝 → 紫):既要冷,又要和暖色在红绿色弱下可分;区间外(暖、绿、洋红)改用蓝。 */
const POSITIVE_HUE_RANGE = [190, 340] as const;
const POSITIVE_HUE_FALLBACK = 250;

/**
 * 线条档对比度地板所对的底面:paper 与「比任何预设的 paper-deep 都略深一点」的画布。
 * 固定常量而不取当前主题的 paper-deep,图表色系因此只随 主色 × 明暗 变化(与预设无关);对比度测试会逐个预设核对真实 paper-deep。
 */
const FLOOR_SURFACES: Readonly<Record<ResolvedColorScheme, readonly [string, string]>> = {
  light: ["#FFFFFF", "#F0F2F5"],
  dark: ["#202227", "#0D0E10"],
};
/** 线条档对比度目标(留 0.05 余量给 hex 取整):浅色 3:1,深色 4.5:1(可承载数据标签)。 */
const STRONG_TARGET: Readonly<Record<ResolvedColorScheme, number>> = { light: 3.05, dark: 4.6 };
const LIGHTNESS_STEP = 0.005;

export type AnchorTemperature = "warm" | "cool" | "mid";

interface Tone {
  readonly L: number;
  readonly C: number;
}

/** 一个色相锚点:面积档在两种明暗下的明度 / 彩度(彩度是目标,超出 sRGB 色域时自动降低);`strongHue` = 线条档色相(缺省同面积档)。 */
interface Anchor {
  readonly name: string;
  readonly hue: number;
  readonly strongHue?: number;
  /** 冷暖:相邻两色不同时为暖或冷(`mid` = 绿 / 灰蓝,可与任何一侧相邻)。 */
  readonly temperature: AnchorTemperature;
  readonly light: Tone;
  readonly dark: Tone;
}

/** 定义顺序:`[0]` = 主色蓝(第 1 色的模板),其余按默认分配顺序。 */
export const SERIES_ANCHORS: readonly Anchor[] = [
  { name: "blue", hue: 262, temperature: "cool", light: { L: 0.68, C: 0.16 }, dark: { L: 0.74, C: 0.15 } },
  { name: "orange", hue: 55, temperature: "warm", light: { L: 0.75, C: 0.155 }, dark: { L: 0.8, C: 0.14 } },
  { name: "teal", hue: 190, temperature: "cool", light: { L: 0.74, C: 0.095 }, dark: { L: 0.78, C: 0.1 } },
  { name: "gold", hue: 90, strongHue: 78, temperature: "warm", light: { L: 0.82, C: 0.145 }, dark: { L: 0.86, C: 0.14 } },
  { name: "violet", hue: 306, temperature: "cool", light: { L: 0.69, C: 0.14 }, dark: { L: 0.75, C: 0.14 } },
  { name: "green", hue: 142, temperature: "mid", light: { L: 0.73, C: 0.15 }, dark: { L: 0.79, C: 0.15 } },
  { name: "rose", hue: 352, temperature: "warm", light: { L: 0.76, C: 0.12 }, dark: { L: 0.8, C: 0.12 } },
  { name: "sky", hue: 238, temperature: "cool", light: { L: 0.81, C: 0.09 }, dark: { L: 0.84, C: 0.09 } },
  { name: "coral", hue: 27, temperature: "warm", light: { L: 0.68, C: 0.16 }, dark: { L: 0.75, C: 0.15 } },
  { name: "slate", hue: 258, temperature: "mid", light: { L: 0.72, C: 0.03 }, dark: { L: 0.76, C: 0.03 } },
];

/** 默认分配顺序:第 i 个序列色用 `SERIES_ANCHORS[SERIES_ORDER[i]]`(`[0]` 恒为 0 = 主色)。 */
export const SERIES_ORDER = [0, 1, 2, 3, 4, 9, 8, 7, 6, 5] as const;

/** 无彩色主色(雅灰)让位的锚点:灰蓝(第 1 色已经是灰蓝)。 */
const SLATE_ANCHOR = 9;
const BLUE_ANCHOR = 0;

interface Scheme {
  /** 色洗占序列色的比例。 */
  readonly wash: number;
  readonly seqL: readonly number[];
  readonly seqC: readonly number[];
  readonly divL: readonly [number, number, number];
  readonly divC: readonly [number, number, number];
  readonly midL: number;
}

const SCHEMES: Readonly<Record<ResolvedColorScheme, Scheme>> = {
  light: {
    wash: 0.12,
    seqL: [0.95, 0.9, 0.83, 0.745, 0.65, 0.55, 0.44],
    seqC: [0.02, 0.05, 0.09, 0.13, 0.16, 0.17, 0.15],
    divL: [0.88, 0.77, 0.62],
    divC: [0.065, 0.12, 0.18],
    midL: 0.94,
  },
  dark: {
    wash: 0.2,
    seqL: [0.3, 0.38, 0.47, 0.57, 0.67, 0.77, 0.87],
    seqC: [0.03, 0.06, 0.09, 0.12, 0.14, 0.14, 0.11],
    divL: [0.5, 0.64, 0.77],
    divC: [0.09, 0.14, 0.17],
    midL: 0.3,
  },
};

/** 起始色相与是否无彩色。 */
export function chartBaseHue(link: string): { hue: number; achromatic: boolean } {
  const { C, h } = hexToOklch(link);
  return C >= ACHROMATIC_CHROMA ? { hue: h, achromatic: false } : { hue: FALLBACK_HUE, achromatic: true };
}

/** 发散正向的色相:主色色相,但落在暖 / 绿区或无彩色时用蓝。 */
export function divergingPositiveHue(link: string): number {
  const { hue, achromatic } = chartBaseHue(link);
  const cool = hue >= POSITIVE_HUE_RANGE[0] && hue <= POSITIVE_HUE_RANGE[1];
  return achromatic || !cool ? POSITIVE_HUE_FALLBACK : hue;
}

/** 发散负向的色相 = 珊瑚红锚点。 */
const NEGATIVE_HUE = SERIES_ANCHORS[8].hue;

const anchorFill = (anchor: Anchor, scheme: ResolvedColorScheme): string => oklchToHex({ ...anchor[scheme], h: anchor.hue });

/** 第 1 色的面积档:主色色相,明度取蓝锚点的明度,彩度跟随链接档(夹在下限与蓝锚点彩度之间);无彩色主色是灰蓝。 */
function slotFill(link: string, scheme: ResolvedColorScheme): string {
  const { L, C } = SERIES_ANCHORS[BLUE_ANCHOR][scheme];
  const { hue, achromatic } = chartBaseHue(link);
  if (achromatic) return oklchToHex({ L, C: ACHROMATIC_SLOT_CHROMA, h: hue });
  return oklchToHex({ L, C: Math.min(C, Math.max(SLOT_CHROMA_FLOOR, hexToOklch(link).C)), h: hue });
}

/**
 * 每个锚点(下标 = `SERIES_ANCHORS` 下标)的面积档:`[0]` = 主色色相的第 1 色;面积档下与第 1 色最近的那个锚点让位给蓝锚点
 * (无彩色主色:灰蓝锚点让位)。主色本身是蓝时没有让位。
 */
export function anchorFills(link: string, scheme: ResolvedColorScheme): string[] {
  const fills = SERIES_ANCHORS.map((anchor) => anchorFill(anchor, scheme));
  const slot = slotFill(link, scheme);
  const blue = fills[BLUE_ANCHOR];
  let dropped = BLUE_ANCHOR;
  if (chartBaseHue(link).achromatic) dropped = SLATE_ANCHOR;
  else {
    let nearest = deltaEOk(slot, blue);
    fills.forEach((fill, i) => {
      const d = deltaEOk(slot, fill);
      if (i !== BLUE_ANCHOR && d < nearest) {
        nearest = d;
        dropped = i;
      }
    });
  }
  const out = [...fills];
  out[BLUE_ANCHOR] = slot;
  if (dropped !== BLUE_ANCHOR) out[dropped] = blue;
  return out;
}

/** 线条档:同色相,浅色下压低明度(深色下抬高)直到对两个底面都达标;彩度保持,超出色域由 `oklchToHex` 降低。 */
function strongOf(fill: string, scheme: ResolvedColorScheme, hue?: number): string {
  const { L, C, h } = hexToOklch(fill);
  const target = STRONG_TARGET[scheme];
  const surfaces = FLOOR_SURFACES[scheme];
  const direction = scheme === "light" ? -1 : 1;
  for (let step = 0; step < 200; step += 1) {
    const hex = oklchToHex({ L: L + direction * step * LIGHTNESS_STEP, C, h: hue ?? h });
    if (surfaces.every((surface) => contrastRatio(hex, surface) >= target)) return hex;
  }
  return fill;
}

/**
 * 每个序列色(下标 = 默认分配顺序)的线条档。第 1 色 = 链接档(对两个底面已 ≥ 3:1);其余由面积档按锚点的线条色相推出。
 * `fills` = `anchorFills` 的结果,`order` 同 `SERIES_ORDER`。
 */
function strongColors(link: string, scheme: ResolvedColorScheme, fills: readonly string[], order: readonly number[]): string[] {
  return order.map((index, slot) => {
    if (slot === 0) return link;
    // 线条档色相偏移只在浅色用(金色压暗会掉进橄榄 / 棕色带);深色下面积档已够亮,不偏移。
    const hue = scheme === "light" ? SERIES_ANCHORS[index].strongHue : undefined;
    return strongOf(fills[index], scheme, hue);
  });
}

/** 分类序列色的面积档(下标 = 默认分配顺序)。 */
export function categoricalColors(link: string, scheme: ResolvedColorScheme, order: readonly number[] = SERIES_ORDER): string[] {
  const fills = anchorFills(link, scheme);
  return order.map((index) => fills[index]);
}

/** 分类序列色的线条档(下标 = 默认分配顺序;第 1 个 = 链接档)。 */
export function categoricalStrongColors(link: string, scheme: ResolvedColorScheme, order: readonly number[] = SERIES_ORDER): string[] {
  return strongColors(link, scheme, anchorFills(link, scheme), order);
}

function sequentialColors(link: string, scheme: Scheme): string[] {
  const { hue, achromatic } = chartBaseHue(link);
  return scheme.seqL.map((L, i) => oklchToHex({ L, C: achromatic ? Math.min(scheme.seqC[i], 0.02) : scheme.seqC[i], h: hue }));
}

function divergingColors(link: string, scheme: Scheme): string[] {
  const positiveHue = divergingPositiveHue(link);
  const side = (hue: number) => scheme.divL.map((L, i) => oklchToHex({ L, C: scheme.divC[i], h: hue }));
  const negative = side(NEGATIVE_HUE);
  const positive = side(positiveHue);
  const mid = oklchToHex({ L: scheme.midL, C: 0.004, h: positiveHue });
  // 令牌顺序:neg-3(最强)→ neg-1 → mid → pos-1 → pos-3(最强);side() 按强度由弱到强排。
  return [...negative.reverse(), mid, ...positive];
}

/**
 * 图表色系。`link` = 该主色 × 明暗下的链接档(`--amber`),`surface` = 卡片底(`paper`,色洗落在它上面)。
 * 色洗是实色(同其它 `-soft` 令牌)。
 */
export function resolveChartPalette(link: string, scheme: ResolvedColorScheme, surface: string): Record<ChartPaletteToken, string> {
  const spec = SCHEMES[scheme];
  const series = categoricalColors(link, scheme);
  const strong = categoricalStrongColors(link, scheme);
  const entries: [ChartPaletteToken, string][] = [];
  CHART_SERIES_TOKENS.forEach((token, i) => entries.push([token, series[i]]));
  CHART_STRONG_TOKENS.forEach((token, i) => entries.push([token, strong[i]]));
  CHART_SOFT_TOKENS.forEach((token, i) => entries.push([token, mix(surface, series[i], spec.wash)]));
  sequentialColors(link, spec).forEach((hex, i) => entries.push([CHART_SEQUENTIAL_TOKENS[i], hex]));
  divergingColors(link, spec).forEach((hex, i) => entries.push([CHART_DIVERGING_TOKENS[i], hex]));
  return Object.fromEntries(entries) as Record<ChartPaletteToken, string>;
}

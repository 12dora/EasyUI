/**
 * 调色板的形状:每个颜色令牌一个 6 位 hex。CSS 侧写成 RGB 通道(`15 23 42`),JS 侧(antd / canvas)直接用 hex。
 *
 * 本文件只放类型、令牌清单与令牌名 → CSS 变量名。
 */
import type { AccentId } from "./types";

/** 图表分类序列色·面积档 `--chart-1 … --chart-10`(柱 / 饼环片 / 面积 / 构成条;第 1 色 = 主色色相,其余是手选色相锚点)。 */
export const CHART_SERIES_TOKENS = ["chart1", "chart2", "chart3", "chart4", "chart5", "chart6", "chart7", "chart8", "chart9", "chart10"] as const;

/** 分类序列色·线条档 `--chart-1-strong … --chart-10-strong`(折线 / 点 / 小标记 / 序列色文字):同色相,对底面 ≥ 3:1;第 1 色 = 主色链接档。 */
export const CHART_STRONG_TOKENS = [
  "chart1Strong",
  "chart2Strong",
  "chart3Strong",
  "chart4Strong",
  "chart5Strong",
  "chart6Strong",
  "chart7Strong",
  "chart8Strong",
  "chart9Strong",
  "chart10Strong",
] as const;

/** 分类序列色对应的实色浅底 `--chart-N-soft`(面积填充、徽标底)。 */
export const CHART_SOFT_TOKENS = [
  "chart1Soft",
  "chart2Soft",
  "chart3Soft",
  "chart4Soft",
  "chart5Soft",
  "chart6Soft",
  "chart7Soft",
  "chart8Soft",
  "chart9Soft",
  "chart10Soft",
] as const;

/** 顺序色阶 `--chart-seq-1 … -7`(主色单色相;浅色下由浅到深,深色下由暗到亮 —— 序号越大越醒目)。 */
export const CHART_SEQUENTIAL_TOKENS = ["chartSeq1", "chartSeq2", "chartSeq3", "chartSeq4", "chartSeq5", "chartSeq6", "chartSeq7"] as const;

/** 发散色阶:按数值从小到大排列(负向最强 → 中值 → 正向最强);`neg-1` / `pos-1` 紧挨中值,强度最弱。 */
export const CHART_DIVERGING_TOKENS = ["chartDivNeg3", "chartDivNeg2", "chartDivNeg1", "chartDivMid", "chartDivPos1", "chartDivPos2", "chartDivPos3"] as const;

/** 图表色系全部令牌(都随主色 × 明暗变化,生成在 `data-accent` 块里)。 */
export const CHART_PALETTE_TOKENS = [...CHART_SERIES_TOKENS, ...CHART_STRONG_TOKENS, ...CHART_SOFT_TOKENS, ...CHART_SEQUENTIAL_TOKENS, ...CHART_DIVERGING_TOKENS] as const;

export type ChartPaletteToken = (typeof CHART_PALETTE_TOKENS)[number];

/** 实体头像的固定分类色:`avatar1 … avatar8`(文字色,过 AA)与 `avatar1Soft …`(实色浅底)。不随主题 / 主色变化,也不与图表共用。 */
export const AVATAR_TOKENS = [
  "avatar1",
  "avatar2",
  "avatar3",
  "avatar4",
  "avatar5",
  "avatar6",
  "avatar7",
  "avatar8",
  "avatar1Soft",
  "avatar2Soft",
  "avatar3Soft",
  "avatar4Soft",
  "avatar5Soft",
  "avatar6Soft",
  "avatar7Soft",
  "avatar8Soft",
] as const;

export type AvatarToken = (typeof AVATAR_TOKENS)[number];

/** 调色板令牌(驼峰)→ CSS 变量 `--<kebab>`。顺序即生成块里的书写顺序。 */
export const PALETTE_TOKENS = [
  "paper",
  "paperDeep",
  "paperSoft",
  "paperSubtle",
  "ink",
  "inkSoft",
  "inkFaint",
  "inkHover",
  "inkActive",
  "hairline",
  "hairlineStrong",
  "hairlineSoft",
  "amber",
  "amberSoft",
  "amberActive",
  "action",
  "actionHover",
  "actionSoft",
  "actionInk",
  "onAction",
  "rowSelected",
  "navActive",
  "navActiveSoft",
  "secondaryFill",
  "secondaryFillHover",
  "secondaryInk",
  "signal",
  "signalInk",
  "signalSoft",
  "bond",
  "evergreen",
  "evergreenInk",
  "evergreenSoft",
  "plum",
  "plumInk",
  "statusDraft",
  "statusPending",
  "statusPendingInk",
  "statusPendingSoft",
  "statusActive",
  "statusStop",
  "statusArchive",
  ...CHART_PALETTE_TOKENS,
  ...AVATAR_TOKENS,
  "overlayScrim",
  "shadowInk",
] as const;

export type PaletteToken = (typeof PALETTE_TOKENS)[number];

/** 一套完整调色板(hex)。 */
export type Palette = Readonly<Record<PaletteToken, string>>;

/** 主色色板:浅色 / 深色各一个基色(亮色版)。链接色、按钮色(深色版)等由 `palette.ts` 按规则派生。 */
export interface AccentSwatch {
  readonly light: string;
  readonly dark: string;
}

/** 浅色中性色(底面、分隔线、文字)。 */
export type NeutralToken = "paper" | "paperDeep" | "paperSoft" | "paperSubtle" | "ink" | "inkSoft" | "inkFaint" | "hairline" | "hairlineStrong" | "hairlineSoft";

/**
 * 主题预设 = 自带主色 + 浅色中性色微调 + 深色版(action)规则。深色调色板所有预设共用。
 * - `deep: "mono"`:按钮色固定近黑 #18181B(雅灰);`"warm"`:压深时混向暖黑 #1C1917(活力橙)。
 * - `flatCards`:卡片不加阴影,只靠发丝线分隔(云白)。
 */
export interface ThemePreset {
  readonly accent: AccentId;
  readonly neutrals: Readonly<Partial<Record<NeutralToken, string>>>;
  readonly deep?: "mono" | "warm";
  readonly flatCards?: boolean;
}

/** 三档阴影(CSS 字符串,颜色只用 `rgb(var(--shadow-ink) / a)`)。 */
export interface ShadowSet {
  readonly card: string;
  readonly raised: string;
  readonly overlay: string;
}

/** 发丝线令牌在 CSS 里带显式 `/ 1`(历史写法,宿主可能按此解析)。 */
export const ALPHA_SUFFIXED_TOKENS: readonly PaletteToken[] = ["hairline", "hairlineStrong", "hairlineSoft"];

/** 令牌(驼峰,数字另起一段)→ CSS 变量名:`chart1Soft` → `--chart-1-soft`,`navActiveSoft` → `--nav-active-soft`。 */
export function tokenCssVar(token: PaletteToken): string {
  // 不用后行断言(iOS 16.4 以下 WebView 解析即报错):先在「小写字母 + 数字」间插 `-`,再拆大写。
  return `--${token.replace(/([a-z])(\d)/g, "$1-$2").replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}

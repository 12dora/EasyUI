/**
 * EasyUI 解析后的设计 token —— JS 侧(antd 主题、内联样式、canvas)的唯一取值来源。
 *
 * `theme.css` 的 `:root` 仍是 CSS 侧的权威(手写,便于宿主覆盖);这里给出同一套默认值的
 * 「解析后」形态(hex / px / CSS 字符串),因为 antd 的 JS 主题 API 读不到 CSS 变量。
 * `tokens.test.ts` 逐项比对本文件与 `theme.css` 的 `:root` 声明,两边不可能悄悄漂移;
 * 改任何一个值,两处一起改。
 *
 * `COLOR` / `STATUS_COLOR` / `SHADOW` 固定是默认预设(navy)的浅色值。主题预设 / 深色 / 主色的取值在
 * `src/appearance/`(单一来源,同时生成 theme.css 的外观块);JS 侧要跟随当前外观时用
 * `appearanceTokens(theme, scheme, accent)` 取解析后的 hex。
 *
 * 静态值(控件几何 `CONTROL`、`COLOR`、字号、缓动……)定义在 tokens-base.ts,本文件原名再导出,只在这里
 * 加按外观解析的 `appearanceTokens`(要加载 `src/appearance/` 的预设与配色)。库内只要静态值的模块从
 * tokens-base 引入,免得一个 `CONTROL` 把外观解析整片拉进宿主测试的模块图;control-tokens.ts 同样转出 `CONTROL`。
 * 动效时长 / 曲线不在这里重复定义:直接复用 `DURATION` / `EASE_*`(motion.ts)。
 */

import { resolvePalette, shadowRecipe } from "./appearance/palette";
import { CHART_DIVERGING_TOKENS, CHART_SEQUENTIAL_TOKENS, CHART_SERIES_TOKENS, CHART_SOFT_TOKENS, CHART_STRONG_TOKENS, type Palette } from "./appearance/palette-types";
import type { AccentId, ResolvedColorScheme, ThemeId } from "./appearance/types";
import { COLOR, hexToRgb, type ColorToken, type StatusColorToken } from "./tokens-base";

export * from "./tokens-base";

/** 图表色系解析后的 hex(`--chart-*`,生成规则见 appearance/chart-palette.ts)。 */
export interface ChartColors {
  /** 分类序列色·面积档 `--chart-1 … -10`(10 个;第 1 个 = 主色色相):柱 / 饼环片 / 面积 / 构成条。 */
  series: string[];
  /** 分类序列色·线条档 `--chart-N-strong`(10 个,与 `series` 同色相,对底色 ≥ 3:1;第 1 个 = 链接档):折线 / 点 / 小标记 / 序列色文字。 */
  seriesStrong: string[];
  /** 序列色的实色浅底 `--chart-N-soft`(10 个)。 */
  seriesSoft: string[];
  /** 顺序色阶 `--chart-seq-1 … -7`(序号越大越醒目)。 */
  sequential: string[];
  /** 发散色阶;`negative` / `positive` 都是由弱到强(`-1` 紧挨中值)。 */
  diverging: { negative: string[]; mid: string; positive: string[] };
}

/** 某一外观下解析后的 JS 侧 token(hex / CSS 字符串),形状与 `COLOR` / `STATUS_COLOR` / `NAVY_ACTION` / `SHADOW` 对应。 */
export interface AppearanceTokens {
  color: Record<ColorToken, string>;
  status: Record<StatusColorToken, string>;
  chart: ChartColors;
  navyAction: { base: string; hover: string; active: string };
  /** 遮罩底色(`--overlay-scrim`),配合透明度使用。 */
  overlayScrim: string;
  shadow: { card: string; raised: string; overlay: string };
}

function colorOf(palette: Palette): Record<ColorToken, string> {
  const color = {} as Record<ColorToken, string>;
  for (const key of Object.keys(COLOR) as ColorToken[]) color[key] = palette[key];
  return color;
}

function statusOf(palette: Palette): Record<StatusColorToken, string> {
  return {
    draft: palette.statusDraft,
    pending: palette.statusPending,
    pendingInk: palette.statusPendingInk,
    pendingSoft: palette.statusPendingSoft,
    active: palette.statusActive,
    stop: palette.statusStop,
    archive: palette.statusArchive,
  };
}

function chartOf(palette: Palette): ChartColors {
  const [neg3, neg2, neg1, mid, pos1, pos2, pos3] = CHART_DIVERGING_TOKENS.map((token) => palette[token]);
  return {
    series: CHART_SERIES_TOKENS.map((token) => palette[token]),
    seriesStrong: CHART_STRONG_TOKENS.map((token) => palette[token]),
    seriesSoft: CHART_SOFT_TOKENS.map((token) => palette[token]),
    sequential: CHART_SEQUENTIAL_TOKENS.map((token) => palette[token]),
    diverging: { negative: [neg1, neg2, neg3], mid, positive: [pos1, pos2, pos3] },
  };
}

/**
 * 外观(预设 × 明暗 × 主色)对应的解析后 token,给读不到 CSS 变量的 JS 消费方(antd 主题、canvas 图表)。
 * 与 theme.css 生成块的层叠结果一致;`("navy", "light", null)` 等于 `COLOR` / `STATUS_COLOR` / `SHADOW`。
 * `scheme` 须是解析后的明暗(`system` 先按 `prefers-color-scheme` 解析)。
 */
export function appearanceTokens(theme: ThemeId, scheme: ResolvedColorScheme, accent: AccentId | null = null): AppearanceTokens {
  const palette = resolvePalette(theme, scheme, accent);
  const ink = hexToRgb(palette.shadowInk).join(" ");
  const recipe = shadowRecipe(scheme, theme);
  const resolveShadow = (value: string) => value.replaceAll("var(--shadow-ink)", ink);
  return {
    color: colorOf(palette),
    status: statusOf(palette),
    chart: chartOf(palette),
    navyAction: { base: palette.action, hover: palette.actionHover, active: palette.inkActive },
    overlayScrim: palette.overlayScrim,
    shadow: { card: resolveShadow(recipe.card), raised: resolveShadow(recipe.raised), overlay: resolveShadow(recipe.overlay) },
  };
}

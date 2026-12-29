/**
 * 图表主题 token(无图表库依赖)。
 *
 * 颜色一律引用 `theme.css` 的 CSS 变量,以 `rgb(var(--x))` 字符串交给 SVG / canvas
 * 以外的渲染器(recharts 等 SVG 呈现属性能解析自定义属性,深色主题自动跟随)。
 * canvas 类库读不到 CSS 变量时,用 `resolveChartColor` 在运行时解析成具体颜色 ——
 * 它只取**当下**的值,主题 / 主色 / 明暗切换后不会自己更新;要随主题实时变色就写 CSS 变量串
 * (`rgb(var(--action))`,SVG 呈现属性能解析),canvas 图表则在外观变化后重新解析并重绘。
 */

import { isAccentId, isThemeId, DEFAULT_SITE_APPEARANCE, type AccentId, type ResolvedColorScheme, type ThemeId } from "./appearance/types";
import { appearanceTokens, type AppearanceTokens } from "./tokens";

/**
 * 10 个分类序列色·面积档(顺序即默认分配顺序;第 1 个 = 主色色相,其余是手选色相锚点,冷暖交替)。
 * 用于柱 / 饼环片 / 面积 / 构成条等**面积**;舒适偏浅,对底色只有 ≥ 1.5:1,读数靠白色分隔线、图例、tooltip 和直接标签。
 * 线 / 点 / 小标记 / 序列色文字用同色相的线条档 `CHART_SERIES_STRONG_VARS`。
 * 只用于「无语义的类别」;成功 / 警告 / 危险走 `CHART_TOKENS.semantic`,不在这里。
 */
export const CHART_SERIES_VARS = [
  "--chart-1",
  "--chart-2",
  "--chart-3",
  "--chart-4",
  "--chart-5",
  "--chart-6",
  "--chart-7",
  "--chart-8",
  "--chart-9",
  "--chart-10",
] as const;

/**
 * 10 个分类序列色·线条档(与 `CHART_SERIES_VARS` 一一对应,同色相,浅色下更深 / 深色下更亮):折线、点、小标记、迷你图描边、
 * 用序列色写的图表文字。对 paper / paper-deep ≥ 3:1(深色 ≥ 4.5:1);第 1 个 = 主色链接档。
 */
export const CHART_SERIES_STRONG_VARS = [
  "--chart-1-strong",
  "--chart-2-strong",
  "--chart-3-strong",
  "--chart-4-strong",
  "--chart-5-strong",
  "--chart-6-strong",
  "--chart-7-strong",
  "--chart-8-strong",
  "--chart-9-strong",
  "--chart-10-strong",
] as const;

/** 分类序列色的实色浅底(面积 / 色块背景)。 */
export const CHART_SERIES_SOFT_VARS = [
  "--chart-1-soft",
  "--chart-2-soft",
  "--chart-3-soft",
  "--chart-4-soft",
  "--chart-5-soft",
  "--chart-6-soft",
  "--chart-7-soft",
  "--chart-8-soft",
  "--chart-9-soft",
  "--chart-10-soft",
] as const;

/** 顺序色阶 7 档(热力 / 分级):序号越大越醒目 —— 浅色下越深,深色下越亮。 */
export const CHART_SEQUENTIAL_VARS = [
  "--chart-seq-1",
  "--chart-seq-2",
  "--chart-seq-3",
  "--chart-seq-4",
  "--chart-seq-5",
  "--chart-seq-6",
  "--chart-seq-7",
] as const;

/** 发散色阶:`negative` / `positive` 都由弱到强(`-1` 紧挨中值,`-3` 最强);负向暖色、正向主色 / 冷色。 */
export const CHART_DIVERGING_VARS = {
  negative: ["--chart-div-neg-1", "--chart-div-neg-2", "--chart-div-neg-3"],
  mid: "--chart-div-mid",
  positive: ["--chart-div-pos-1", "--chart-div-pos-2", "--chart-div-pos-3"],
} as const;

/** 有语义的序列(达成 / 预警 / 逾期)用状态色的文字档:对底色 ≥ 4.5:1,图形与标签通用。 */
export const CHART_SEMANTIC_VARS = { success: "--evergreen-ink", warning: "--status-pending-ink", danger: "--signal-ink" } as const;

/**
 * 主色家族(界面色,跟随 `data-accent`):只在标记必须与主按钮 / 选中态等界面主色一致时用,
 * 不是分类色阶,不要按下标当序列取色。分类序列(含单序列)用 `--chart-N`;`--chart-1-strong` 是链接档,不等于 `--action`。
 * 列在这里是为了让 `ChartColorVar` / `resolveChartColor` 接受这组变量。
 */
export const CHART_ACTION_VARS = ["--action", "--action-hover", "--action-soft", "--action-ink", "--on-action"] as const;

export type ChartColorVar =
  | (typeof CHART_SERIES_VARS)[number]
  | (typeof CHART_SERIES_STRONG_VARS)[number]
  | (typeof CHART_SERIES_SOFT_VARS)[number]
  | (typeof CHART_SEQUENTIAL_VARS)[number]
  | (typeof CHART_DIVERGING_VARS.negative)[number]
  | (typeof CHART_DIVERGING_VARS.positive)[number]
  | typeof CHART_DIVERGING_VARS.mid
  | (typeof CHART_SEMANTIC_VARS)[keyof typeof CHART_SEMANTIC_VARS]
  | (typeof CHART_ACTION_VARS)[number]
  | "--hairline"
  | "--ink-faint"
  | "--ink"
  | "--paper";

type StaticColorVar = Extract<ChartColorVar, (typeof CHART_ACTION_VARS)[number] | (typeof CHART_SEMANTIC_VARS)[keyof typeof CHART_SEMANTIC_VARS] | "--hairline" | "--ink-faint" | "--ink" | "--paper">;

/** 变量 → 外观 token 里的解析后 hex(单值变量)。 */
const TOKEN_OF: Record<StaticColorVar, (tokens: AppearanceTokens) => string> = {
  "--action": (t) => t.color.action,
  "--action-hover": (t) => t.color.actionHover,
  "--action-soft": (t) => t.color.actionSoft,
  "--action-ink": (t) => t.color.actionInk,
  "--on-action": (t) => t.color.onAction,
  "--evergreen-ink": (t) => t.color.evergreenInk,
  "--status-pending-ink": (t) => t.status.pendingInk,
  "--signal-ink": (t) => t.color.signalInk,
  "--hairline": (t) => t.color.hairline,
  "--ink-faint": (t) => t.color.inkFaint,
  "--ink": (t) => t.color.ink,
  "--paper": (t) => t.color.paper,
};

/** 成组变量 → 在对应数组里的取值(顺序与变量表一致)。 */
function paletteHex(varName: ChartColorVar, { chart }: AppearanceTokens): string | undefined {
  const lists: ReadonlyArray<readonly [readonly string[], readonly string[]]> = [
    [CHART_SERIES_VARS, chart.series],
    [CHART_SERIES_STRONG_VARS, chart.seriesStrong],
    [CHART_SERIES_SOFT_VARS, chart.seriesSoft],
    [CHART_SEQUENTIAL_VARS, chart.sequential],
    [CHART_DIVERGING_VARS.negative, chart.diverging.negative],
    [CHART_DIVERGING_VARS.positive, chart.diverging.positive],
    [[CHART_DIVERGING_VARS.mid], [chart.diverging.mid]],
  ];
  for (const [names, values] of lists) {
    const index = names.indexOf(varName);
    if (index >= 0) return values[index];
  }
  return undefined;
}

function tokenHex(varName: ChartColorVar, tokens: AppearanceTokens): string {
  return paletteHex(varName, tokens) ?? TOKEN_OF[varName as StaticColorVar](tokens);
}

const fallbackCache = new Map<string, AppearanceTokens>();

/** `<html>` 上的外观属性(没有 DOM / 没有属性 = 缺省外观、浅色)。 */
function documentAppearance(): { theme: ThemeId; scheme: ResolvedColorScheme; accent: AccentId | null } {
  const root = typeof document === "undefined" ? null : document.documentElement;
  const theme = root?.getAttribute("data-theme");
  const accent = root?.getAttribute("data-accent");
  return {
    theme: isThemeId(theme) ? theme : DEFAULT_SITE_APPEARANCE.theme,
    scheme: root?.getAttribute("data-color-scheme") === "dark" ? "dark" : "light",
    accent: isAccentId(accent) ? accent : null,
  };
}

/**
 * SSR / 变量缺失时的回退色:取 `appearanceTokens` 的解析值(与 theme.css 生成块一致),按 `<html>` 上的
 * `data-theme` / `data-color-scheme` / `data-accent` 选外观 —— 深色下回退也是深色值。
 */
export function chartFallbackColor(varName: ChartColorVar): string {
  const { theme, scheme, accent } = documentAppearance();
  const key = `${theme}.${scheme}.${accent ?? "-"}`;
  let tokens = fallbackCache.get(key);
  if (!tokens) {
    tokens = appearanceTokens(theme, scheme, accent);
    fallbackCache.set(key, tokens);
  }
  return tokenHex(varName, tokens);
}

const cssColor = (name: string) => `rgb(var(${name}))`;

export const CHART_TOKENS = {
  /** 分类序列色·面积档 10 个(CSS 变量引用,按默认分配顺序;相邻序列在色弱下也可区分):柱 / 饼环片 / 面积 / 构成条。 */
  series: CHART_SERIES_VARS.map(cssColor),
  /** 与 `series` 一一对应的线条档(同色相,对底色 ≥ 3:1):折线 / 点 / 小标记 / 迷你图描边 / 序列色文字。 */
  seriesStrong: CHART_SERIES_STRONG_VARS.map(cssColor),
  /** 与 `series` 一一对应的实色浅底。 */
  seriesSoft: CHART_SERIES_SOFT_VARS.map(cssColor),
  /** 顺序色阶 7 档(热力 / 分级):`[0]` 最弱,`[6]` 最强。 */
  sequential: CHART_SEQUENTIAL_VARS.map(cssColor),
  /** 发散色阶:`negative` / `positive` 由弱到强(`[0]` 紧挨中值,`[2]` 最强);整条色阶从左到右 = `[...negative].reverse()` + mid + `positive`。 */
  diverging: {
    negative: CHART_DIVERGING_VARS.negative.map(cssColor),
    mid: cssColor(CHART_DIVERGING_VARS.mid),
    positive: CHART_DIVERGING_VARS.positive.map(cssColor),
  },
  /** 有语义的序列(达成 / 预警 / 逾期):状态色,不进分类色。 */
  semantic: {
    success: cssColor(CHART_SEMANTIC_VARS.success),
    warning: cssColor(CHART_SEMANTIC_VARS.warning),
    danger: cssColor(CHART_SEMANTIC_VARS.danger),
  },
  /** 网格线:结构线发丝色。 */
  grid: "rgb(var(--hairline))",
  /** 坐标轴文字。 */
  axis: "rgb(var(--ink-soft))",
  /** 参考线及其标签。 */
  reference: "rgb(var(--ink-faint))",
  tooltip: {
    background: "rgb(var(--paper))",
    border: "rgb(var(--hairline))",
    text: "rgb(var(--ink))",
  },
} as const;

/** 图表固定高度(px);容器只负责宽度。 */
export const CHART_HEIGHT = 240;

/** 图表入场动画。减少动态效果时由调用方关闭。 */
export const CHART_ANIMATION = { durationMs: 600, easing: "ease-out" } as const;

function hexWithAlpha(hex: string, alpha?: number): string {
  if (alpha === undefined) return hex;
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/**
 * 运行时把 token 解析成具体颜色(给读不到 CSS 变量的 canvas 图表库)。**只取当下的值**:
 * 外观切换后要重新调用;随主题实时变色的 SVG / CSS 场景直接写变量串(`rgb(var(--action))`)。
 * `theme.css` 的变量是空格分隔的 RGB 通道(可能带 `/ a`),SSR 或变量缺失时回退 hex。
 */
export function resolveChartColor(varName: ChartColorVar, alpha?: number): string {
  const fallback = hexWithAlpha(chartFallbackColor(varName), alpha);
  if (typeof document === "undefined" || typeof getComputedStyle !== "function") return fallback;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  const channels = raw.split("/")[0]?.trim().split(/\s+/) ?? [];
  if (channels.length !== 3 || channels.some((c) => !/^\d+(\.\d+)?$/.test(c))) return fallback;
  const rgb = channels.join(", ");
  return alpha === undefined ? `rgb(${rgb})` : `rgba(${rgb}, ${alpha})`;
}

// 坐标轴刻度 / 不完整月份(纯函数,见 chart-format.ts)。
export * from "./chart-format";

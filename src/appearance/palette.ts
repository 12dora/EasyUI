/**
 * 解析一组外观(预设 × 明暗 × 主色)对应的完整调色板 —— theme.css 生成块与 JS 侧(antd / 图表)共用这一个函数,
 * 规则与定稿预览页(`build()` / `styled('deep')` / `deepOf()`)一致。
 *
 * 「深色统一」:主色不直接做填充。
 * - `--action` 操作色 = 主色的深色版:浅色下晴空蓝 → 恰好海军蓝 #0F172A,雅灰预设 → #18181B,
 *   暖色预设混向 #1C1917,其余混向 #0F172A 68%;深色下 = 主色混白 62%。
 *   按钮、开关、勾选、进度、导航当前项、页签下划线、分段切换、选中筛选、分页当前、日历选中、表格选中行都用它。
 * - `--row-selected` 表格选中行 / 选中卡片的浅底:比 `--action-soft` 更淡(浅色 4%、深色 6%),
 *   保证行内的弱文字(ink-soft / ink-faint)在选中行上仍过 AA(深色若按预览页的 10%,ink-faint 只有 4.1:1)。
 * - `--amber` 链接 / 焦点色 = 主色混 #0F172A 25%(深色混白 20%);信息提示的浅底用 `--amber-soft`。
 * - `--nav-active` 导航选中的指示条 / 文字 / 图标 = 链接档(深色即其亮档),`--nav-active-soft` = 它在卡片底上的浅底(实色)。
 * - `--secondary-fill` / `--secondary-fill-hover` 次级按钮浅底 = 链接档叠在卡片底上(浅色 10% / 16%,深色 20% / 25%),
 *   文字 `--secondary-ink` = 链接档(深色取亮一档,25% 浅底上才过 AA)。
 * - `--chart-*` 图表色系(分类 / 顺序 / 发散)由链接档推出,规则见 `chart-palette.ts`。
 */
import { ACCENT_SWATCHES } from "./accents";
import { AVATAR_COLORS } from "./avatar-palette";
import { resolveChartPalette } from "./chart-palette";
import { mix } from "./color-math";
import { DARK_NEUTRALS, DARK_SEMANTIC, DARK_SHADOWS, LIGHT_NEUTRALS, LIGHT_SEMANTIC, LIGHT_SHADOWS } from "./dark";
import { CHART_PALETTE_TOKENS, type ChartPaletteToken, type Palette, type PaletteToken, type ShadowSet, type ThemePreset } from "./palette-types";
import { THEME_PRESETS } from "./presets";
import type { AccentId, ResolvedColorScheme, ThemeId } from "./types";

const NAVY = "#0F172A";
const SKY = "#1F5EFF";
const WHITE = "#FFFFFF";
/** 导航选中浅底:链接档叠在卡片底上的比例(深色底上 8% 几乎看不见,加到 14%)。 */
const NAV_WASH = { light: 0.08, dark: 0.14 } as const;
/** 次级按钮(`variant="secondary"`)链接档浅底:链接色叠在卡片底上的比例,静止 / 悬停。 */
const SECONDARY_WASH = { light: [0.1, 0.16], dark: [0.2, 0.25] } as const;

/** 随主色变化的令牌(`data-accent` 块写的就是这些)。 */
export const ACCENT_FAMILY_TOKENS = [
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
  "inkHover",
  "inkActive",
  ...CHART_PALETTE_TOKENS,
] as const satisfies readonly PaletteToken[];

type CoreFamilyToken = Exclude<(typeof ACCENT_FAMILY_TOKENS)[number], ChartPaletteToken>;
type AccentFamily = Record<(typeof ACCENT_FAMILY_TOKENS)[number], string>;

/** 主色的深色版(操作色)。 */
export function deepOf(accent: string, scheme: ResolvedColorScheme, preset: ThemePreset): string {
  if (scheme === "dark") return mix(accent, WHITE, 0.62);
  if (accent.toUpperCase() === SKY) return NAVY;
  if (preset.deep === "mono") return "#18181B";
  return mix(accent, preset.deep === "warm" ? "#1C1917" : NAVY, 0.68);
}

function coreFamily(accent: string, scheme: ResolvedColorScheme, preset: ThemePreset, surface: string): Record<CoreFamilyToken, string> {
  const action = deepOf(accent, scheme, preset);
  if (scheme === "dark") {
    const amber = mix(accent, WHITE, 0.2);
    const amberActive = mix(amber, WHITE, 0.15);
    const actionHover = mix(action, WHITE, 0.3);
    return {
      amber,
      amberSoft: mix(surface, accent, 0.18),
      amberActive,
      action,
      actionHover,
      actionSoft: mix(surface, action, 0.16),
      actionInk: mix(action, WHITE, 0.25),
      onAction: "#141518",
      rowSelected: mix(surface, action, 0.06),
      navActive: amber,
      navActiveSoft: mix(surface, amber, NAV_WASH.dark),
      secondaryFill: mix(surface, amber, SECONDARY_WASH.dark[0]),
      secondaryFillHover: mix(surface, amber, SECONDARY_WASH.dark[1]),
      // 深色 25% 浅底上原链接档只有 ~4.0:1,文字取亮一档(= amberActive)保证 AA。
      secondaryInk: amberActive,
      inkHover: actionHover,
      inkActive: mix(action, "#000000", 0.12),
    };
  }
  const amber = mix(accent, NAVY, 0.25);
  const actionHover = mix(action, "#334155", 0.35);
  return {
    amber,
    amberSoft: mix(WHITE, accent, 0.09),
    amberActive: mix(amber, "#000000", 0.16),
    action,
    actionHover,
    actionSoft: mix(WHITE, action, 0.07),
    actionInk: action,
    onAction: WHITE,
    rowSelected: mix(surface, action, 0.04),
    navActive: amber,
    navActiveSoft: mix(surface, amber, NAV_WASH.light),
    secondaryFill: mix(surface, amber, SECONDARY_WASH.light[0]),
    secondaryFillHover: mix(surface, amber, SECONDARY_WASH.light[1]),
    secondaryInk: amber,
    inkHover: actionHover,
    inkActive: mix(action, "#000000", 0.3),
  };
}

function accentFamily(accent: string, scheme: ResolvedColorScheme, preset: ThemePreset, surface: string): AccentFamily {
  const core = coreFamily(accent, scheme, preset, surface);
  return { ...core, ...resolveChartPalette(core.amber, scheme, surface) };
}

export function resolvePalette(theme: ThemeId, scheme: ResolvedColorScheme, accent: AccentId | null): Palette {
  const preset = THEME_PRESETS[theme];
  const accentHex = ACCENT_SWATCHES[accent ?? preset.accent][scheme];
  const neutrals = scheme === "dark" ? DARK_NEUTRALS : { ...LIGHT_NEUTRALS, ...preset.neutrals };
  const semantic = scheme === "dark" ? DARK_SEMANTIC : LIGHT_SEMANTIC;
  return { ...neutrals, ...semantic, ...AVATAR_COLORS[scheme], ...accentFamily(accentHex, scheme, preset, neutrals.paper) };
}

/** 阴影配方(CSS 字符串,引用 `--shadow-ink`)。云白预设与深色下卡片不加阴影。 */
export function shadowRecipe(scheme: ResolvedColorScheme, theme: ThemeId = "navy"): ShadowSet {
  if (scheme === "dark") return DARK_SHADOWS;
  return THEME_PRESETS[theme].flatCards ? { ...LIGHT_SHADOWS, card: "none" } : LIGHT_SHADOWS;
}

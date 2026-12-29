/**
 * 主题卡片缩略图与主色色块的取色:一律从色板模块解析(`resolvePalette`),不在设置页里另写一份颜色 ——
 * 预设或色板调了值,卡片自动跟着变。
 */
import { ACCENT_SWATCHES } from "../../appearance/accents";
import { resolvePalette } from "../../appearance/palette";
import { THEME_PRESETS } from "../../appearance/presets";
import type { AccentId, ResolvedColorScheme, ThemeId } from "../../appearance/types";

/** 缩略图的几个面:工作区、侧栏 / 卡片、描边、正文 / 次要文字、主按钮。 */
export interface ThemePreviewColors {
  canvas: string;
  surface: string;
  border: string;
  text: string;
  textFaint: string;
  action: string;
}

/** 解析 `theme` 预设在 `scheme` 下(带当前主色)的缩略图配色。 */
export function themePreviewColors(theme: ThemeId, scheme: ResolvedColorScheme, accent: AccentId | null): ThemePreviewColors {
  const palette = resolvePalette(theme, scheme, accent);
  return {
    canvas: palette.paperDeep,
    surface: palette.paper,
    border: palette.hairline,
    text: palette.ink,
    textFaint: palette.inkFaint,
    action: palette.action,
  };
}

/** 色块颜色:主色基色(亮色版)在当前明暗下的值。`accent: null`(主题自带)取 `theme` 预设自带的主色。 */
export function accentSwatchColor(theme: ThemeId, scheme: ResolvedColorScheme, accent: AccentId | null): string {
  return ACCENT_SWATCHES[accent ?? THEME_PRESETS[theme].accent][scheme];
}

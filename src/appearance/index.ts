/**
 * 外观:主题预设、主色、明暗模式。色板单一来源 —— 生成 theme.css 的外观块,也供 antd / 图表在 JS 侧取值
 * (解析后的 hex 见 `@easy-enterprise/ui/tokens` 的 `appearanceTokens`)。
 */
export * from "./types";
export { ACCENT_SWATCHES } from "./accents";
export { contrastRatio, mix, mixHex, relativeLuminance } from "./color-math";
export { DARK_NEUTRALS, DARK_SEMANTIC, DARK_SHADOWS, LIGHT_NEUTRALS, LIGHT_SEMANTIC, LIGHT_SHADOWS } from "./dark";
export { ACCENT_FAMILY_TOKENS, deepOf, resolvePalette, shadowRecipe } from "./palette";
export { PALETTE_TOKENS } from "./palette-types";
export type { AccentSwatch, NeutralToken, Palette, PaletteToken, ShadowSet, ThemePreset } from "./palette-types";
export { THEME_PRESETS } from "./presets";
export {
  APPEARANCE_BOOTSTRAP_SCRIPT,
  APPEARANCE_COOKIE,
  APPEARANCE_COOKIE_MAX_AGE,
  PREFERS_DARK_QUERY,
  appearanceCookieAssignment,
  applyAppearance,
  formatAppearanceCookie,
  parseAppearanceCookie,
  prefersDarkColorScheme,
  resolveAppearance,
  resolveColorScheme,
  siteAppearanceFromSettings,
  writeAppearanceCookie,
  type SiteAppearanceFields,
} from "./resolve";
export { applyCookieAppearance, useCookieAppearance } from "./cookie-appearance";
export { AppearanceProvider, useAppearance, type AppearanceProviderProps, type AppearanceState } from "./appearance-provider";

/**
 * 外观(主题预设 / 强调色 / 明暗模式)的公共类型与 id 白名单。
 *
 * id 白名单与内核(GeneralSettings / UiPreferences 的校验)一一对应;改动须两边同步。
 * 预设与色板的取值在 `presets.ts` / `accents.ts`,本文件只放类型与 id,服务端组件也能直接取。
 */

/** 主题预设 id(浅色调色板),按展示顺序。`navy` 是缺省预设(`<html>` 上没有 `data-theme` 即为它)。 */
export const THEME_IDS = ["navy", "cloud", "gray", "corporate", "indigo", "jade", "orange"] as const;
export type ThemeId = (typeof THEME_IDS)[number];

/** 强调色色板 id;`null` 表示用预设自带的强调色。 */
export const ACCENT_IDS = ["sky", "corporate", "indigo", "grape", "jade", "forest", "orange", "rouge", "gray"] as const;
export type AccentId = (typeof ACCENT_IDS)[number];

/** 明暗模式:`system` 运行时按 `prefers-color-scheme` 解析。 */
export const COLOR_SCHEMES = ["light", "dark", "system"] as const;
export type ColorScheme = (typeof COLOR_SCHEMES)[number];

/** 解析后的明暗(写到 `<html data-color-scheme>` 的值)。 */
export type ResolvedColorScheme = "light" | "dark";

/** 一份完整的外观。 */
export interface AppearanceSettings {
  theme: ThemeId;
  accent: AccentId | null;
  colorScheme: ColorScheme;
}

/** 全站外观(管理员在「外观」页设置):`locked` 为真时成员不能改。 */
export interface SiteAppearanceSettings extends AppearanceSettings {
  locked: boolean;
}

/** 个人外观偏好:`"site"` = 跟随全站;`accent: null` = 用预设自带的强调色。 */
export interface UserAppearancePreference {
  theme: ThemeId | "site";
  accent: AccentId | "site" | null;
  colorScheme: ColorScheme | "site";
}

/** 实际生效的外观:`colorScheme` 已解析为明 / 暗,`colorSchemeSetting` 是解析前的设置(可能是 `system`)。 */
export interface ResolvedAppearance {
  theme: ThemeId;
  accent: AccentId | null;
  colorScheme: ResolvedColorScheme;
  colorSchemeSetting: ColorScheme;
}

/** 全站外观缺省值:navy 预设、预设强调色、浅色、不锁定。 */
export const DEFAULT_SITE_APPEARANCE: SiteAppearanceSettings = { theme: "navy", accent: null, colorScheme: "light", locked: false };

/** 个人外观缺省值:三项都跟随全站。 */
export const DEFAULT_USER_APPEARANCE: UserAppearancePreference = { theme: "site", accent: "site", colorScheme: "site" };

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && (THEME_IDS as readonly string[]).includes(value);
}

export function isAccentId(value: unknown): value is AccentId {
  return typeof value === "string" && (ACCENT_IDS as readonly string[]).includes(value);
}

export function isColorScheme(value: unknown): value is ColorScheme {
  return typeof value === "string" && (COLOR_SCHEMES as readonly string[]).includes(value);
}

/**
 * 从 `/auth/session` 的 `preferences` 读个人外观:缺失或不认识的值一律按 `"site"`(跟随全站);
 * `accent: null` 保留(用预设自带的强调色)。宿主的身份映射与快照解析共用这一个函数。
 */
export function parseUserAppearancePreference(raw: unknown): UserAppearancePreference {
  const value = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const accent = value.accent;
  return {
    theme: isThemeId(value.theme) ? value.theme : "site",
    accent: accent === null || isAccentId(accent) ? accent : "site",
    colorScheme: isColorScheme(value.colorScheme) ? value.colorScheme : "site",
  };
}

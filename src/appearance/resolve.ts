/**
 * 外观解析(全站 × 个人 → 生效值)、DOM 写入、免闪 cookie 与首屏引导脚本。纯函数 + 一个 DOM 写入,不依赖 React。
 *
 * DOM 约定(`<html>` 上):`data-theme`(缺省 = navy 预设)、`data-accent`(缺省 = 预设强调色)、
 * `data-color-scheme`(恒为解析后的 light / dark)与 CSS `color-scheme`。没有任何属性 = navy 预设、浅色。
 */

import {
  ACCENT_IDS,
  DEFAULT_SITE_APPEARANCE,
  THEME_IDS,
  isAccentId,
  isColorScheme,
  isThemeId,
  type AppearanceSettings,
  type ColorScheme,
  type ResolvedAppearance,
  type ResolvedColorScheme,
  type SiteAppearanceSettings,
  type UserAppearancePreference,
} from "./types";

/** 免闪 cookie 名;值形如 `navy.-.system`(主题.强调色.模式,`-` = 预设强调色)。 */
export const APPEARANCE_COOKIE = "easy-ui-appearance";

/** cookie 有效期:一年(秒)。 */
export const APPEARANCE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

const NO_ACCENT = "-";

/** 系统深色偏好的媒体查询。 */
export const PREFERS_DARK_QUERY = "(prefers-color-scheme: dark)";

/** `system` 按系统偏好解析为明 / 暗。 */
export function resolveColorScheme(scheme: ColorScheme, prefersDark: boolean): ResolvedColorScheme {
  if (scheme === "system") return prefersDark ? "dark" : "light";
  return scheme;
}

function pickTheme(site: SiteAppearanceSettings, user: Partial<UserAppearancePreference>): AppearanceSettings["theme"] {
  return isThemeId(user.theme) ? user.theme : site.theme;
}

function pickAccent(site: SiteAppearanceSettings, user: Partial<UserAppearancePreference>): AppearanceSettings["accent"] {
  if (user.accent === null) return null;
  return isAccentId(user.accent) ? user.accent : site.accent;
}

function pickScheme(site: SiteAppearanceSettings, user: Partial<UserAppearancePreference>): ColorScheme {
  return isColorScheme(user.colorScheme) ? user.colorScheme : site.colorScheme;
}

/**
 * 生效外观:全站锁定、个人缺失或为 `"site"`(以及不认识的值)→ 取全站值,否则取个人值。
 * `prefersDark` 只用来解析 `system`(缺省按浅色,服务端渲染与没有 matchMedia 的环境如此)。
 */
export function resolveAppearance(
  site: SiteAppearanceSettings | null | undefined,
  user?: Partial<UserAppearancePreference> | null,
  prefersDark = false,
): ResolvedAppearance {
  const base = site ?? DEFAULT_SITE_APPEARANCE;
  const own = base.locked || !user ? {} : user;
  const colorSchemeSetting = pickScheme(base, own);
  return {
    theme: pickTheme(base, own),
    accent: pickAccent(base, own),
    colorScheme: resolveColorScheme(colorSchemeSetting, prefersDark),
    colorSchemeSetting,
  };
}

/** 生效外观 → cookie 值(存解析前的模式,`system` 由引导脚本按当次系统偏好解析)。 */
export function formatAppearanceCookie(appearance: Pick<ResolvedAppearance, "theme" | "accent" | "colorSchemeSetting">): string {
  return [appearance.theme, appearance.accent ?? NO_ACCENT, appearance.colorSchemeSetting].join(".");
}

/** cookie 值 → 外观;缺失或任一段不认识返回 null(整份作废)。也接受整串 `document.cookie`。 */
export function parseAppearanceCookie(raw: string | null | undefined): AppearanceSettings | null {
  const parts = safeDecode(cookieValueOf(raw)).split(".");
  if (parts.length !== 3) return null;
  const [theme, accent, colorScheme] = parts;
  if (!isThemeId(theme) || !isColorScheme(colorScheme)) return null;
  if (accent === NO_ACCENT) return { theme, accent: null, colorScheme };
  return isAccentId(accent) ? { theme, accent, colorScheme } : null;
}

function cookieValueOf(raw: string | null | undefined): string {
  if (!raw) return "";
  return (raw.includes("=") ? readCookieValue(raw) : raw) ?? "";
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return "";
  }
}

function readCookieValue(cookieHeader: string): string | null {
  for (const part of cookieHeader.split(";")) {
    const index = part.indexOf("=");
    if (index > 0 && part.slice(0, index).trim() === APPEARANCE_COOKIE) return part.slice(index + 1).trim();
  }
  return null;
}

/** 完整的 `Set-Cookie` / `document.cookie` 赋值串(path=/,一年,SameSite=Lax)。 */
export function appearanceCookieAssignment(value: string): string {
  return `${APPEARANCE_COOKIE}=${encodeURIComponent(value)}; path=/; max-age=${APPEARANCE_COOKIE_MAX_AGE}; SameSite=Lax`;
}

/** 浏览器端写 cookie;无 document 或被禁用时静默跳过。 */
export function writeAppearanceCookie(value: string): void {
  if (typeof document === "undefined") return;
  try {
    document.cookie = appearanceCookieAssignment(value);
  } catch {
    // 存储被禁用:只是下一次首屏会先按缺省画一帧。
  }
}

function setOrRemove(root: HTMLElement, name: string, value: string | null): void {
  if (value === null) root.removeAttribute(name);
  else root.setAttribute(name, value);
}

/** 把生效外观写到根元素(通常是 `document.documentElement`)。 */
export function applyAppearance(root: HTMLElement, resolved: Pick<ResolvedAppearance, "theme" | "accent" | "colorScheme">): void {
  setOrRemove(root, "data-theme", resolved.theme === DEFAULT_SITE_APPEARANCE.theme ? null : resolved.theme);
  setOrRemove(root, "data-accent", resolved.accent);
  root.setAttribute("data-color-scheme", resolved.colorScheme);
  root.style.colorScheme = resolved.colorScheme;
}

/** 当前系统是否偏好深色;没有 matchMedia(服务端、老环境)按浅色。 */
export function prefersDarkColorScheme(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(PREFERS_DARK_QUERY).matches;
}


/** 通用设置里的四个外观字段(驼峰,来自 `/app-settings/general`)。 */
export interface SiteAppearanceFields {
  appearanceTheme?: unknown;
  appearanceAccent?: unknown;
  appearanceColorScheme?: unknown;
  appearanceLocked?: unknown;
}

/**
 * 通用设置 → 全站外观,三态:
 * - 入参 `null` / `undefined`(通用设置还没读到)→ `undefined`:未知,`AppearanceProvider` 不写 `<html>` 与 cookie;
 * - 已读到但四个外观字段都没有(老后端)→ `null`:没有单独的全站外观,取缺省(或外层已知的);
 * - 否则 → 全站外观对象(不认识的值逐项回退缺省)。
 */
export function siteAppearanceFromSettings(value: SiteAppearanceFields | null | undefined): SiteAppearanceSettings | null | undefined {
  if (!value) return undefined;
  const { appearanceTheme, appearanceAccent, appearanceColorScheme, appearanceLocked } = value;
  if (appearanceTheme === undefined && appearanceAccent === undefined && appearanceColorScheme === undefined && appearanceLocked === undefined) return null;
  return {
    theme: isThemeId(appearanceTheme) ? appearanceTheme : DEFAULT_SITE_APPEARANCE.theme,
    accent: isAccentId(appearanceAccent) ? appearanceAccent : null,
    colorScheme: isColorScheme(appearanceColorScheme) ? appearanceColorScheme : DEFAULT_SITE_APPEARANCE.colorScheme,
    locked: appearanceLocked === true,
  };
}

/**
 * 首屏引导脚本(ES5,自包含):宿主把它作为 `<html>` 的第一个子元素内联(`<script dangerouslySetInnerHTML>`),
 * 读 `easy-ui-appearance` cookie、按 matchMedia 解析 `system`,在第一帧之前写好属性。cookie 缺失或不合约时什么也不做。
 */
export const APPEARANCE_BOOTSTRAP_SCRIPT = [
  "(function(){try{",
  `var m=document.cookie.match(/(?:^|;\\s*)${APPEARANCE_COOKIE}=([^;]*)/);if(!m)return;`,
  'var p=decodeURIComponent(m[1]).split(".");if(p.length!==3)return;',
  "var t=p[0],a=p[1],s=p[2];",
  `if(!/^(${THEME_IDS.join("|")})$/.test(t))return;`,
  `if(a!=="${NO_ACCENT}"&&!/^(${ACCENT_IDS.join("|")})$/.test(a))return;`,
  "if(!/^(light|dark|system)$/.test(s))return;",
  `if(s==="system")s=window.matchMedia&&window.matchMedia("${PREFERS_DARK_QUERY}").matches?"dark":"light";`,
  "var r=document.documentElement;",
  `if(t==="${DEFAULT_SITE_APPEARANCE.theme}")r.removeAttribute("data-theme");else r.setAttribute("data-theme",t);`,
  `if(a==="${NO_ACCENT}")r.removeAttribute("data-accent");else r.setAttribute("data-accent",a);`,
  'r.setAttribute("data-color-scheme",s);r.style.colorScheme=s;',
  "}catch(e){}})();",
].join("");

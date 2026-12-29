// @vitest-environment happy-dom
/**
 * 用户风险:管理员锁定后成员仍能换主题;cookie 坏了把页面刷成怪色;首屏引导脚本在第一帧之前没写对属性,
 * 深色用户每次打开先闪一帧白。
 */
import { afterEach, describe, expect, it } from "vitest";

import {
  APPEARANCE_BOOTSTRAP_SCRIPT,
  APPEARANCE_COOKIE,
  appearanceCookieAssignment,
  applyAppearance,
  formatAppearanceCookie,
  parseAppearanceCookie,
  resolveAppearance,
  siteAppearanceFromSettings,
} from "./resolve";
import { DEFAULT_SITE_APPEARANCE, parseUserAppearancePreference, type SiteAppearanceSettings } from "./types";

const SITE: SiteAppearanceSettings = { theme: "corporate", accent: "jade", colorScheme: "light", locked: false };

function clearRoot() {
  const root = document.documentElement;
  for (const name of ["data-theme", "data-accent", "data-color-scheme"]) root.removeAttribute(name);
  root.style.colorScheme = "";
  document.cookie = `${APPEARANCE_COOKIE}=; path=/; max-age=0`;
}

function stubMatchMedia(dark: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({ matches: dark && query.includes("dark"), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }),
  });
}

function runBootstrap() {
  // 与宿主内联 <script> 同样的执行方式:一段独立的源码。
  new Function(APPEARANCE_BOOTSTRAP_SCRIPT)();
}

afterEach(clearRoot);

describe("resolveAppearance", () => {
  it("个人缺失或为 site:取全站值", () => {
    expect(resolveAppearance(SITE, null)).toEqual({ theme: "corporate", accent: "jade", colorScheme: "light", colorSchemeSetting: "light" });
    expect(resolveAppearance(SITE, { theme: "site", accent: "site", colorScheme: "site" })).toMatchObject({ theme: "corporate", accent: "jade", colorScheme: "light" });
  });

  it("未锁定:个人值生效,accent null = 预设强调色", () => {
    expect(resolveAppearance(SITE, { theme: "orange", accent: null, colorScheme: "dark" })).toEqual({ theme: "orange", accent: null, colorScheme: "dark", colorSchemeSetting: "dark" });
  });

  it("锁定:个人值一律不生效", () => {
    expect(resolveAppearance({ ...SITE, locked: true }, { theme: "orange", accent: "rouge", colorScheme: "dark" })).toMatchObject({ theme: "corporate", accent: "jade", colorScheme: "light" });
  });

  it("system 按系统偏好解析;不认识的值回退全站;没有全站用缺省", () => {
    expect(resolveAppearance(SITE, { colorScheme: "system" }, true)).toMatchObject({ colorScheme: "dark", colorSchemeSetting: "system" });
    expect(resolveAppearance(SITE, { colorScheme: "system" }, false).colorScheme).toBe("light");
    expect(resolveAppearance(SITE, { theme: "bogus" as never, accent: "pink" as never }).theme).toBe("corporate");
    expect(resolveAppearance(null, null)).toMatchObject({ theme: DEFAULT_SITE_APPEARANCE.theme, accent: null, colorScheme: "light" });
  });
});

describe("appearance cookie", () => {
  it("格式化与解析往返;- 表示预设强调色", () => {
    const value = formatAppearanceCookie({ theme: "corporate", accent: null, colorSchemeSetting: "system" });
    expect(value).toBe("corporate.-.system");
    expect(parseAppearanceCookie(value)).toEqual({ theme: "corporate", accent: null, colorScheme: "system" });
    expect(parseAppearanceCookie("jade.rouge.dark")).toEqual({ theme: "jade", accent: "rouge", colorScheme: "dark" });
  });

  it("也接受整串 cookie header", () => {
    expect(parseAppearanceCookie(`a=1; ${APPEARANCE_COOKIE}=cloud.gray.light; b=2`)).toEqual({ theme: "cloud", accent: "gray", colorScheme: "light" });
    expect(parseAppearanceCookie("a=1; b=2")).toBeNull();
  });

  it("任一段不认识整份作废", () => {
    for (const raw of [null, undefined, "", "corporate", "corporate.-", "pink.-.light", "corporate.pink.light", "corporate.-.dim", "corporate.-.light.x", "%E0%A4%A"]) {
      expect(parseAppearanceCookie(raw)).toBeNull();
    }
  });

  it("赋值串:path=/、一年、SameSite=Lax", () => {
    expect(appearanceCookieAssignment("corporate.-.system")).toBe(`${APPEARANCE_COOKIE}=corporate.-.system; path=/; max-age=31536000; SameSite=Lax`);
  });
});

describe("applyAppearance", () => {
  it("navy 预设与预设强调色不写属性,明暗恒写解析值", () => {
    const root = document.documentElement;
    applyAppearance(root, { theme: "corporate", accent: "rouge", colorScheme: "dark" });
    expect([root.getAttribute("data-theme"), root.getAttribute("data-accent"), root.getAttribute("data-color-scheme"), root.style.colorScheme]).toEqual(["corporate", "rouge", "dark", "dark"]);
    applyAppearance(root, { theme: "navy", accent: null, colorScheme: "light" });
    expect([root.hasAttribute("data-theme"), root.hasAttribute("data-accent"), root.getAttribute("data-color-scheme")]).toEqual([false, false, "light"]);
  });
});

describe("siteAppearanceFromSettings", () => {
  it("老后端(四项都没有)返回 null;不认识的值逐项回退", () => {
    expect(siteAppearanceFromSettings({})).toBeNull();
    expect(siteAppearanceFromSettings({ appearanceTheme: "jade", appearanceAccent: "rouge", appearanceColorScheme: "system", appearanceLocked: true })).toEqual({ theme: "jade", accent: "rouge", colorScheme: "system", locked: true });
    expect(siteAppearanceFromSettings({ appearanceTheme: "x", appearanceAccent: "y", appearanceColorScheme: "z", appearanceLocked: "yes" })).toEqual({ theme: "navy", accent: null, colorScheme: "light", locked: false });
  });
});

describe("siteAppearanceFromSettings 三态", () => {
  it("设置还没读到(null / undefined)= 未知 undefined;读到但无外观字段 = null;有字段 = 对象", () => {
    expect(siteAppearanceFromSettings(null)).toBeUndefined();
    expect(siteAppearanceFromSettings(undefined)).toBeUndefined();
    expect(siteAppearanceFromSettings({})).toBeNull();
    expect(siteAppearanceFromSettings({ appearanceTheme: "jade" })).toEqual({ theme: "jade", accent: null, colorScheme: "light", locked: false });
  });
});

describe("parseUserAppearancePreference", () => {
  it("keeps known ids and explicit null accent", () => {
    expect(parseUserAppearancePreference({ theme: "jade", accent: null, colorScheme: "dark" })).toEqual({ theme: "jade", accent: null, colorScheme: "dark" });
  });

  it("falls back to site for missing or unknown values", () => {
    expect(parseUserAppearancePreference({ theme: "teal", accent: "blue", colorScheme: "dim" })).toEqual({ theme: "site", accent: "site", colorScheme: "site" });
    expect(parseUserAppearancePreference(undefined)).toEqual({ theme: "site", accent: "site", colorScheme: "site" });
  });
});

describe("APPEARANCE_BOOTSTRAP_SCRIPT", () => {
  it("是 ES5:没有箭头函数、let/const、模板串", () => {
    expect(APPEARANCE_BOOTSTRAP_SCRIPT).not.toMatch(/=>|\blet\b|\bconst\b|`/);
  });

  it("读 cookie 写属性;system 按 matchMedia 解析", () => {
    stubMatchMedia(true);
    document.cookie = `${APPEARANCE_COOKIE}=corporate.rouge.system; path=/`;
    runBootstrap();
    const root = document.documentElement;
    expect([root.getAttribute("data-theme"), root.getAttribute("data-accent"), root.getAttribute("data-color-scheme"), root.style.colorScheme]).toEqual(["corporate", "rouge", "dark", "dark"]);
  });

  it("navy 与 - 不写属性;浅色系统下 system → light", () => {
    stubMatchMedia(false);
    document.cookie = `${APPEARANCE_COOKIE}=navy.-.system; path=/`;
    runBootstrap();
    const root = document.documentElement;
    expect([root.hasAttribute("data-theme"), root.hasAttribute("data-accent"), root.getAttribute("data-color-scheme")]).toEqual([false, false, "light"]);
  });

  it("cookie 缺失或不合约:什么也不做、不抛错", () => {
    stubMatchMedia(true);
    runBootstrap();
    for (const raw of ["corporate", "pink.-.dark", "corporate.pink.dark", "corporate.-.dim", "%E0%A4%A"]) {
      document.cookie = `${APPEARANCE_COOKIE}=${raw}; path=/`;
      expect(runBootstrap).not.toThrow();
    }
    const root = document.documentElement;
    expect([root.hasAttribute("data-theme"), root.hasAttribute("data-accent"), root.hasAttribute("data-color-scheme")]).toEqual([false, false, false]);
  });
});

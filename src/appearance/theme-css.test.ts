/**
 * 用户风险:外观色值只有一份源头(src/appearance/*.ts)。theme.css 的生成块一旦落后于源头,
 * 切换主题时 CSS 页面和 antd / 图表(读 TS 色板)会差一个色号;`:root` 默认值一旦被改,
 * 不带属性的首屏就不再是默认预设 navy 浅色。
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { applyGeneratedBlock, BLOCK_END, BLOCK_START, hexToChannels, NOT_PRINT_START, tokenDeclaration } from "../../scripts/theme-css.mjs";
import { ACCENT_SWATCHES } from "./accents";
import { LIGHT_SHADOWS } from "./dark";
import { ACCENT_FAMILY_TOKENS, resolvePalette, shadowRecipe } from "./palette";
import { ALPHA_SUFFIXED_TOKENS, PALETTE_TOKENS, tokenCssVar, type PaletteToken } from "./palette-types";
import { THEME_PRESETS } from "./presets";
import { ACCENT_IDS, THEME_IDS, type AccentId, type ResolvedColorScheme, type ThemeId } from "./types";

const css = readFileSync(new URL("../theme.css", import.meta.url), "utf8");
const api = { resolvePalette, shadowRecipe, THEME_PRESETS, ACCENT_SWATCHES, PALETTE_TOKENS, ACCENT_FAMILY_TOKENS, tokenCssVar };

/** 第一个裸 `:root { … }` 块(颜色令牌所在)。 */
const rootBlock = /(^|\n):root\s*\{([^}]*)\}/.exec(css)?.[2] ?? "";

function rootVar(name: string): string | undefined {
  return rootBlock.match(new RegExp(`(?:^|[\\s;])${name}:\\s*([^;]+);`))?.[1].trim();
}

interface ParsedRule {
  attrs: Record<string, string>;
  decls: Record<string, string>;
}

function parseRules(text: string): ParsedRule[] {
  return Array.from(text.matchAll(/(:root[^{]*)\{([^}]*)\}/g), (m) => {
    const attrs = Object.fromEntries(Array.from(m[1].matchAll(/\[(data-[a-z-]+)="([^"]+)"\]/g), (a) => [a[1], a[2]]));
    const decls = Object.fromEntries(Array.from(m[2].matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g), (d) => [d[1], d[2].trim()]));
    return { attrs, decls };
  });
}

/** 去掉所有 `@media not print { … }`(按花括号配对):打印时这些规则不存在。 */
function withoutNotPrint(text: string): string {
  let out = text;
  for (let at = out.indexOf(NOT_PRINT_START); at !== -1; at = out.indexOf(NOT_PRINT_START)) {
    let depth = 0;
    let end = at + NOT_PRINT_START.length - 1;
    for (let i = end; i < out.length; i += 1) {
      if (out[i] === "{") depth += 1;
      if (out[i] === "}") depth -= 1;
      if (depth === 0) { end = i; break; }
    }
    out = out.slice(0, at) + out.slice(end + 1);
  }
  return out;
}

/** 解析生成块:选择器里的 `[data-x="y"]` 与声明。`print` = 模拟打印(丢掉 `@media not print` 里的规则)。 */
function generatedRules(print = false): ParsedRule[] {
  const whole = css.slice(css.indexOf(BLOCK_START), css.indexOf(BLOCK_END));
  return parseRules(print ? withoutNotPrint(whole) : whole);
}

/** 模拟层叠:`:root` 默认值,然后按特异性(属性个数)稳定排序、后者胜。返回颜色令牌 + `--shadow-card`。 */
function cascade(html: Record<string, string>, print = false): Record<string, string> {
  const matching = generatedRules(print).filter((rule) => Object.entries(rule.attrs).every(([k, v]) => html[k] === v));
  const ordered = matching.map((rule, index) => ({ rule, index })).sort((a, b) => Object.keys(a.rule.attrs).length - Object.keys(b.rule.attrs).length || a.index - b.index);
  const values: Record<string, string> = {};
  for (const token of PALETTE_TOKENS) values[tokenCssVar(token)] = rootVar(tokenCssVar(token)) ?? "";
  values["--shadow-card"] = rootVar("--shadow-card") ?? "";
  for (const { rule } of ordered) Object.assign(values, rule.decls);
  return values;
}

function expectedChannels(token: PaletteToken, hex: string): string {
  return `${hexToChannels(hex)}${ALPHA_SUFFIXED_TOKENS.includes(token) ? " / 1" : ""}`;
}

describe("theme.css 生成块", () => {
  it("与 scripts/theme-css.mjs 的输出逐字一致(改色值后运行 pnpm theme:css)", () => {
    expect(applyGeneratedBlock(css, api)).toBe(css);
  });

  it(":root 默认值 = 默认预设 navy 浅色(每个调色板令牌)", () => {
    const palette = resolvePalette("navy", "light", null);
    for (const token of PALETTE_TOKENS) {
      expect(rootVar(tokenCssVar(token)), token).toBe(expectedChannels(token, palette[token]));
    }
  });

  it("圆角:控件 6px、卡片 8px、对话框 12px", () => {
    expect([rootVar("--radius-control"), rootVar("--radius-surface"), rootVar("--radius-dialog")]).toEqual(["6px", "8px", "12px"]);
  });

  it(":root 阴影 = LIGHT_SHADOWS 配方", () => {
    expect(rootVar("--shadow-card")).toBe(LIGHT_SHADOWS.card);
    expect(rootVar("--shadow-raised")).toBe(LIGHT_SHADOWS.raised);
    expect(rootVar("--shadow-overlay")).toBe(LIGHT_SHADOWS.overlay);
  });

  it("操作色规则:晴空蓝 → 海军蓝,雅灰 → #18181B,深色下填充上写 #141518", () => {
    expect(resolvePalette("navy", "light", null).action).toBe("#0F172A");
    expect(resolvePalette("cloud", "light", "sky").action).toBe("#0F172A");
    expect(resolvePalette("gray", "light", null).action).toBe("#18181B");
    expect(resolvePalette("jade", "dark", null).onAction).toBe("#141518");
  });
});

describe("theme.css 生成块:层叠与打印", () => {
  it("每个预设 × 明暗 × 主色:CSS 层叠结果 = resolvePalette(antd / 图表用的值)", () => {
    const schemes: ResolvedColorScheme[] = ["light", "dark"];
    const accents: (AccentId | null)[] = [null, ...ACCENT_IDS];
    for (const theme of THEME_IDS as readonly ThemeId[]) {
      for (const scheme of schemes) {
        for (const accent of accents) {
          const html: Record<string, string> = { "data-color-scheme": scheme };
          if (theme !== "navy") html["data-theme"] = theme;
          if (accent) html["data-accent"] = accent;
          const values = cascade(html);
          const palette = resolvePalette(theme, scheme, accent);
          for (const token of PALETTE_TOKENS) {
            expect(values[tokenCssVar(token)], `${theme}/${scheme}/${accent}/${token}`).toBe(expectedChannels(token, palette[token]));
          }
          expect(values["--shadow-card"], `${theme}/${scheme} shadow-card`).toBe(shadowRecipe(scheme, theme).card);
        }
      }
    }
  });

  it("打印:深色页面的层叠结果 = 同预设 × 主色的浅色值(颜色令牌与阴影)", () => {
    const accents: (AccentId | null)[] = [null, ...ACCENT_IDS];
    for (const theme of THEME_IDS as readonly ThemeId[]) {
      for (const accent of accents) {
        const html: Record<string, string> = { "data-color-scheme": "dark" };
        if (theme !== "navy") html["data-theme"] = theme;
        if (accent) html["data-accent"] = accent;
        const values = cascade(html, true);
        const palette = resolvePalette(theme, "light", accent);
        for (const token of PALETTE_TOKENS) {
          expect(values[tokenCssVar(token)], `print ${theme}/${accent}/${token}`).toBe(expectedChannels(token, palette[token]));
        }
        expect(values["--shadow-card"], `print ${theme} shadow-card`).toBe(shadowRecipe("light", theme).card);
      }
    }
  });

  it("打印:深色选择器全部在 @media not print 里;打印恒为浅色 color-scheme(!important 压过内联)", () => {
    const whole = css.slice(css.indexOf(BLOCK_START), css.indexOf(BLOCK_END));
    expect(whole).toContain(NOT_PRINT_START);
    expect(withoutNotPrint(whole)).not.toContain('[data-color-scheme="dark"]');
    expect(whole).toMatch(/@media print \{\s*:root \{\s*color-scheme: light !important;/);
    const dark = cascade({ "data-color-scheme": "dark" });
    expect(dark["--ink"]).toBe(expectedChannels("ink", resolvePalette("navy", "dark", null).ink));
  });

  it("每个主色在浅色与深色下各有一个选择器块", () => {
    const rules = generatedRules();
    for (const accent of Object.keys(ACCENT_SWATCHES)) {
      const own = rules.filter((rule) => rule.attrs["data-accent"] === accent && !rule.attrs["data-theme"]);
      expect(own.map((rule) => rule.attrs["data-color-scheme"] ?? "light").sort(), accent).toEqual(["dark", "light"]);
    }
  });

  it("声明写法:通道,发丝线带 / 1", () => {
    expect(tokenDeclaration("ink", "#0f172a", tokenCssVar)).toBe("--ink: 15 23 42;");
    expect(tokenDeclaration("hairline", "#E2E8F0", tokenCssVar)).toBe("--hairline: 226 232 240 / 1;");
    expect(() => hexToChannels("#FFF")).toThrow();
  });

  it("令牌 → 变量名:数字另起一段", () => {
    expect([tokenCssVar("chart1"), tokenCssVar("chart10Soft"), tokenCssVar("chart3Strong"), tokenCssVar("chartSeq7"), tokenCssVar("chartDivNeg3"), tokenCssVar("navActiveSoft")]).toEqual([
      "--chart-1",
      "--chart-10-soft",
      "--chart-3-strong",
      "--chart-seq-7",
      "--chart-div-neg-3",
      "--nav-active-soft",
    ]);
    expect(tokenDeclaration("chart2", "#7D9034", tokenCssVar)).toBe("--chart-2: 125 144 52;");
  });

  it("每个主色块都带完整的主色家族(含导航选中与图表色系)", () => {
    const accentRule = generatedRules().find((rule) => rule.attrs["data-accent"] === "grape" && !rule.attrs["data-theme"] && !rule.attrs["data-color-scheme"]);
    for (const token of [...ACCENT_FAMILY_TOKENS]) expect(accentRule?.decls[tokenCssVar(token)], token).toBeDefined();
    expect(Object.keys(accentRule?.decls ?? {})).toContain("--chart-div-pos-3");
    expect(Object.keys(accentRule?.decls ?? {})).toContain("--nav-active-soft");
  });

  it("找不到标记时报错,不猜插入位置", () => {
    expect(() => applyGeneratedBlock(":root {}", api)).toThrow();
  });
});

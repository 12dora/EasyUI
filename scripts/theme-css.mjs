#!/usr/bin/env node
/**
 * 生成 theme.css 的外观块(主题预设 / 深色 / 主色的选择器块),源头是 src/appearance/ 的 TS 色板与派生规则。
 *
 *   node scripts/theme-css.mjs           就地改写 src/theme.css 标记之间的内容
 *   node scripts/theme-css.mjs --check   只核对,不一致时退出码 1
 *
 * `:root` 默认值仍是手写的(带说明注释),由 src/appearance/theme-css.test.ts 锁定等于默认预设(navy)浅色。
 * 生成块之外的内容一个字节都不动。生成逻辑是纯函数,色板模块由调用方传入(CLI 自己加载,测试用 vitest 加载)。
 */
import { readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

export const BLOCK_START = "/* <easy-appearance:generated>";
export const BLOCK_END = "/* </easy-appearance:generated> */";

const THEME_CSS = fileURLToPath(new URL("../src/theme.css", import.meta.url));
const DARK = ':root[data-color-scheme="dark"]';
const DEFAULT_THEME = "navy";
export const NOT_PRINT_START = "@media not print {";

const HEADER = `${BLOCK_START} 由 scripts/theme-css.mjs 从 src/appearance/ 生成,勿手改;改色值后运行 \`pnpm theme:css\`。
   书写顺序就是优先级(同特异性后者胜):预设(浅色) → 深色基底 → 深色 × 预设 → 主色(浅色) → 预设 × 主色(浅色,
   只有操作色规则特殊的预设才有) → 深色 × 主色。深色的两组(深色基底 + 深色 × 预设、深色 × 主色)包在 \`@media not print\` 里:
   打印时这些规则不存在,走的就是浅色层叠(同预设 × 主色的浅色值)。不带任何属性时只有上面的 :root 生效 = 默认预设 navy 浅色。 */`;

/** 打印恒为浅色:\`applyAppearance\` 与引导脚本写在 <html> 上的内联 color-scheme 只有 !important 能压过。 */
const PRINT_COLOR_SCHEME = "@media print {\n  :root {\n    color-scheme: light !important;\n  }\n}";

/** `#0F172A` → `15 23 42`。 */
export function hexToChannels(hex) {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!match) throw new Error(`Unsupported hex colour: ${hex}`);
  return [match[1], match[2], match[3]].map((h) => parseInt(h, 16)).join(" ");
}

const ALPHA_SUFFIXED = new Set(["hairline", "hairlineStrong", "hairlineSoft"]);

/** 令牌 → `--name: r g b;`(发丝线带 `/ 1`,与 :root 写法一致)。`cssVar` = 令牌 → 变量名(src/appearance 的 `tokenCssVar`)。 */
export function tokenDeclaration(token, hex, cssVar) {
  const suffix = ALPHA_SUFFIXED.has(token) ? " / 1" : "";
  return `${cssVar(token)}: ${hexToChannels(hex)}${suffix};`;
}

function rule(selector, lines) {
  return lines.length === 0 ? null : `${selector} {\n${lines.map((line) => `  ${line}`).join("\n")}\n}`;
}

function diff(api, palette, base) {
  return api.PALETTE_TOKENS.filter((token) => palette[token].toUpperCase() !== base[token].toUpperCase());
}

function declare(api, palette, tokens) {
  return tokens.map((token) => tokenDeclaration(token, palette[token], api.tokenCssVar));
}

function pick(palette, tokens) {
  return Object.fromEntries(tokens.map((token) => [token, palette[token]]));
}

const themeIds = (api) => Object.keys(api.THEME_PRESETS).filter((id) => id !== DEFAULT_THEME);
const accentIds = (api) => Object.keys(api.ACCENT_SWATCHES);

function lightPresetRules(api) {
  const base = api.resolvePalette(DEFAULT_THEME, "light", null);
  return themeIds(api).map((id) => {
    const palette = api.resolvePalette(id, "light", null);
    const card = api.shadowRecipe("light", id).card;
    const shadow = card === api.shadowRecipe("light", DEFAULT_THEME).card ? [] : [`--shadow-card: ${card};`];
    return rule(`:root[data-theme="${id}"]`, [...declare(api, palette, diff(api, palette, base)), ...shadow]);
  });
}

function darkBaseRule(api) {
  const palette = api.resolvePalette(DEFAULT_THEME, "dark", null);
  const shadows = Object.entries(api.shadowRecipe("dark", DEFAULT_THEME)).map(([name, value]) => `--shadow-${name}: ${value};`);
  return rule(DARK, ["color-scheme: dark;", ...declare(api, palette, api.PALETTE_TOKENS), ...shadows]);
}

function darkPresetRules(api) {
  const base = api.resolvePalette(DEFAULT_THEME, "dark", null);
  return themeIds(api).map((id) => {
    const palette = api.resolvePalette(id, "dark", null);
    return rule(`${DARK}[data-theme="${id}"]`, declare(api, palette, diff(api, palette, base)));
  });
}

function accentRules(api, scheme) {
  const prefix = scheme === "dark" ? DARK : ":root";
  return accentIds(api).map((accent) =>
    rule(`${prefix}[data-accent="${accent}"]`, declare(api, api.resolvePalette(DEFAULT_THEME, scheme, accent), api.ACCENT_FAMILY_TOKENS)),
  );
}

/** 预设 × 主色:只写「预设块 + 主色块」叠出来仍不对的令牌(雅灰 / 活力橙的操作色规则不同)。 */
function comboRules(api, scheme) {
  const prefix = scheme === "dark" ? DARK : ":root";
  return themeIds(api).flatMap((id) =>
    accentIds(api).map((accent) => {
      const stacked = { ...api.resolvePalette(id, scheme, null), ...pick(api.resolvePalette(DEFAULT_THEME, scheme, accent), api.ACCENT_FAMILY_TOKENS) };
      const actual = api.resolvePalette(id, scheme, accent);
      return rule(`${prefix}[data-theme="${id}"][data-accent="${accent}"]`, declare(api, actual, diff(api, actual, stacked)));
    }),
  );
}

/** 一组规则包进 \`@media not print\`(缩进两格);空组返回 null。 */
function notPrint(rules) {
  const kept = rules.filter(Boolean);
  if (kept.length === 0) return null;
  const body = kept.map((text) => text.split("\n").map((line) => `  ${line}`).join("\n")).join("\n\n");
  return `${NOT_PRINT_START}\n${body}\n}`;
}

/** 整个生成块(含首尾标记)。`api` = src/appearance 的 resolvePalette / shadowRecipe / 预设 / 色板 / 令牌清单。 */
export function buildGeneratedBlock(api) {
  const rules = [
    ...lightPresetRules(api),
    notPrint([darkBaseRule(api), ...darkPresetRules(api)]),
    ...accentRules(api, "light"),
    ...comboRules(api, "light"),
    notPrint([...accentRules(api, "dark"), ...comboRules(api, "dark")]),
    PRINT_COLOR_SCHEME,
  ].filter(Boolean);
  return [HEADER, ...rules, BLOCK_END].join("\n\n");
}

/** 把 css 里标记之间的内容换成最新生成块;找不到标记直接报错(不猜插入位置)。 */
export function applyGeneratedBlock(css, api) {
  const start = css.indexOf(BLOCK_START);
  const end = css.indexOf(BLOCK_END);
  if (start < 0 || end < start) throw new Error("theme.css 缺少 <easy-appearance:generated> 标记");
  return css.slice(0, start) + buildGeneratedBlock(api) + css.slice(end + BLOCK_END.length);
}

/** Node 直接跑 .ts(类型擦除)时补上源码里省略的 `.ts` 扩展名。 */
function allowExtensionlessTs() {
  registerHooks({
    resolve(specifier, context, nextResolve) {
      try {
        return nextResolve(specifier, context);
      } catch (error) {
        if (!specifier.startsWith(".") || /\.[cm]?[jt]sx?$/.test(specifier)) throw error;
        return nextResolve(`${specifier}.ts`, context);
      }
    },
  });
}

async function loadApi() {
  allowExtensionlessTs();
  const [palette, presets, accents, types] = await Promise.all([
    import("../src/appearance/palette.ts"),
    import("../src/appearance/presets.ts"),
    import("../src/appearance/accents.ts"),
    import("../src/appearance/palette-types.ts"),
  ]);
  return { ...palette, ...presets, ...accents, ...types };
}

async function main(argv) {
  const api = await loadApi();
  const current = readFileSync(THEME_CSS, "utf8");
  const next = applyGeneratedBlock(current, api);
  if (argv.includes("--check")) {
    if (next !== current) {
      console.error("src/theme.css 的外观生成块已过期:运行 pnpm theme:css");
      process.exit(1);
    }
    console.log("theme.css 外观生成块是最新的");
    return;
  }
  if (next !== current) writeFileSync(THEME_CSS, next);
  console.log(next === current ? "theme.css 无变化" : "已更新 src/theme.css 外观生成块");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main(process.argv.slice(2));

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const spec = readFileSync(new URL("../docs/DESIGN-SPEC.md", import.meta.url), "utf8");
const theme = readFileSync(new URL("./theme.css", import.meta.url), "utf8");

/**
 * 规范里允许出现、但不在 theme.css 声明的变量。保持最少,每项写明原因;
 * 一旦 theme.css 开始声明它,测试会要求从这里删掉。
 */
const NOT_IN_THEME: Readonly<Record<string, string>> = {
  "--font-geist-sans": "宿主(如 next/font)可选注入的字体变量,theme.css 只以 var() 兜底引用",
  "--app-shell-main-pt": "AppShell 在主区根节点内联发布(APP_SHELL_MAIN_PADDING_TOP_VAR),随断点变化;吸顶页头的挡板读它",
  "--app-shell-main-pb": "AppShell 在主区根节点内联发布(APP_SHELL_MAIN_PADDING_BOTTOM_VAR),随断点变化",
  "--easy-form-label-width": "FormLayout 在根节点按 labelWidth 内联发布",
  "--description-label-width": "DescriptionList 横排名列宽:宿主在清单或祖先上设置,组件只以 var(…,8rem) 兜底引用",
  "--app-shell-main-px": "AppShell 在主区根节点内联发布(APP_SHELL_MAIN_PADDING_X_VAR),随断点变化;PageHeader bleed=\"phone\" 读它",
  "--easy-safe-bottom-min": "安全区底边最小值:.easy-safe-bottom 只以 var() 兜底引用,宿主 / 紧凑外壳按需在节点上设置",
  "--easy-repeatable-cols": "RepeatableRows 在根节点按 columns 内联发布",
  "--easy-motion-*": "motionStyle() 按解析出的动效规格内联写入,theme.css 只以 var() 兜底引用",
  "--eui-row-exit-*": "rowMotion 在表格根节点内联写入退场规格(明细行继承),theme.css 只以 var() 兜底引用",
  "--easy-safe-bottom-inset": "安全区底边覆盖值:--easy-safe-bottom 只以 var() 兜底引用,钉钉等 WebView 宿主在根节点设置",
  "--easy-section-nav-top": "SectionNav 按吸顶页眉下沿在目录 / SplitPane 根节点内联发布",
};

/** theme.css 中所有声明过的自定义属性(`--name:`)。 */
function declaredTokens(css: string): Set<string> {
  const names = new Set<string>();
  for (const match of css.matchAll(/(--[a-z][a-z0-9-]*)\s*:/g)) names.add(match[1]);
  return names;
}

/** 规范里出现的变量名;`--duration-*` 这类通配写法原样保留星号。 */
function mentionedTokens(markdown: string): string[] {
  const found = markdown.match(/--[a-z][a-z0-9-]*\*?/g) ?? [];
  return [...new Set(found)];
}

function isDeclared(token: string, declared: Set<string>): boolean {
  if (!token.endsWith("*")) return declared.has(token);
  const prefix = token.slice(0, -1);
  return [...declared].some((name) => name.startsWith(prefix));
}

/** 读 theme.css `:root` 里某个变量的原始值(取首次声明,即默认值)。 */
function rootValue(name: string): string | undefined {
  const escaped = name.replace(/[-]/g, "\\-");
  return theme.match(new RegExp(`${escaped}\\s*:\\s*([^;]+);`))?.[1]?.trim();
}

const declared = declaredTokens(theme);
const mentioned = mentionedTokens(spec);

describe("DESIGN-SPEC 令牌与 theme.css 一致", () => {
  it("规范里确实列出了令牌(防止解析失效后空跑)", () => {
    expect(mentioned.length).toBeGreaterThan(40);
  });

  it("规范提到的每个变量都在 theme.css 声明(白名单除外)", () => {
    const missing = mentioned.filter((token) => !(token in NOT_IN_THEME) && !isDeclared(token, declared));
    expect(missing, `theme.css 未声明:${missing.join(", ")}`).toEqual([]);
  });

  it("白名单最小化:每项都在规范中被引用,且 theme.css 尚未声明", () => {
    for (const token of Object.keys(NOT_IN_THEME)) {
      expect(mentioned, `${token} 已不在规范中,请从白名单删除`).toContain(token);
      expect(declared.has(token), `${token} 已在 theme.css 声明,请从白名单删除`).toBe(false);
    }
  });
});

describe("DESIGN-SPEC 数值与 theme.css 一致", () => {
  it("字号档表格的字号 / 行高等于 theme.css", () => {
    const rows = [...spec.matchAll(/`(--text-size-[a-z-]+)`\s*\|\s*(\d+)\s*\/\s*(\d+)/g)];
    expect(rows.length).toBe(9);
    for (const [, name, size, lineHeight] of rows) {
      expect(rootValue(name), name).toBe(`${size}px`);
      expect(rootValue(`${name}-lh`), `${name}-lh`).toBe(`${lineHeight}px`);
    }
  });

  it("动效时长表格的毫秒数等于 theme.css", () => {
    const rows = [...spec.matchAll(/`(--duration-[a-z]+)`\s*\|\s*(\d+)ms/g)];
    expect(rows.length).toBe(5);
    for (const [, name, ms] of rows) {
      const seconds = Number.parseFloat(rootValue(name) ?? "NaN");
      expect(Math.round(seconds * 1000), name).toBe(Number(ms));
    }
  });

  it("圆角与密度变量的默认值等于 theme.css", () => {
    expect(rootValue("--radius-control")).toBe("6px");
    expect(rootValue("--radius-surface")).toBe("8px");
    expect(rootValue("--radius-dialog")).toBe("12px");
    const rows = [...spec.matchAll(/`(--ui-[a-z-]+)`\s*\|\s*(\d+)px\s*\|/g)];
    expect(rows.length).toBe(5);
    for (const [, name, px] of rows) expect(rootValue(name), name).toBe(`${px}px`);
  });
});

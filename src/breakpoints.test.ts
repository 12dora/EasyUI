/**
 * 用户风险:同一个断点在 JS、theme.css、print.css、Tailwind 类名、antd 屏幕 token 里各写一份,
 * 改一处漏一处就会出现「侧栏已收起却还不算手机」「打印画布按 px 切、页面按 rem 切」这类只在
 * 非默认字号或中间宽度才暴露的错位。断点表 `BREAKPOINTS_REM` 是唯一来源:这里逐条核对手写的 CSS,
 * 并保证 src 的 JS 里不再冒出字面量宽度查询。
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { EASY_ANTD_THEME_TOKEN } from "./antd/theme";
import { DENSITY_SCALE } from "./tokens";
import {
  ANTD_SCREEN_TOKEN,
  BREAKPOINTS_REM,
  CLASS_BREAKPOINTS,
  DESCRIPTION_LIST_COLUMN_MARGIN_REM,
  DESCRIPTION_LIST_HORIZONTAL_GAP_REM,
  DESCRIPTION_LIST_HORIZONTAL_LABEL_REM,
  DESCRIPTION_LIST_HORIZONTAL_MIN_VALUE_REM,
  DESCRIPTION_LIST_LABEL_CELL_REM,
  DESCRIPTION_LIST_MIN_COLUMN_REM,
  DESCRIPTION_LIST_MIN_VALUE_REM,
  DESCRIPTION_LIST_WIDEST_GAP_REM,
  FIELD_START_CONTROL_MIN_REM,
  FIELD_START_GAP_REM,
  FIELD_START_LABEL_MAX_REM,
  FORM_COLUMN_MIN_REM,
  FORM_GRID_WIDEST_GAP_REM,
  SETTINGS_GROUP_CONTENT_MIN_REM,
  SETTINGS_GROUP_GAP_REM,
  SETTINGS_GROUP_HEADING_MIN_REM,
  belowWidthQuery,
  minWidthQuery,
  remToPx,
} from "./breakpoints";
import { FORM_GRID_GAP_VAR } from "./primitives/form-grid";
import { SIDEBAR_NARROW_QUERY } from "./shell/sidebar-state";
import { PHONE_MAX_WIDTH_PX } from "./testing-playwright/kit.mjs";
import { DESKTOP_MEDIA_QUERY, PHONE_MEDIA_QUERY } from "./primitives/use-media-query";

const SRC = fileURLToPath(new URL(".", import.meta.url));

function walk(dir: string, accept: (file: string) => boolean): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path, accept);
    return accept(path) ? [path] : [];
  });
}

const stripCssComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const cssFiles = walk(SRC, (file) => file.endsWith(".css"));
const theme = stripCssComments(readFileSync(join(SRC, "theme.css"), "utf8"));
const print = stripCssComments(readFileSync(join(SRC, "print", "print.css"), "utf8"));

const B = BREAKPOINTS_REM;
const VIEWPORT_VALUES: readonly number[] = Object.values(B.viewport);
const WORKSPACE_VALUES: readonly number[] = Object.values(B.workspace);

type QueryKind = "media" | "container";

/**
 * 分组核对:视口查询(`@media` / `min-[..]` / `max-[..]`)只认 `viewport`;容器查询按容器名只认对应的值。
 * 命名容器 `workspace`:样式表里只认 `workspace` 档(`ws-*`),类名里另加 `repeatableRowsXs`;未命名容器 = Tailwind 缺省 `@md` / `@lg`。
 */
/** 具名容器各自允许的档(`workspace` 另按来源分,见下)。 */
const CONTAINER_VALUES: Readonly<Record<string, readonly number[]>> = {
  "easy-stat-trend": [B.statTrendMin],
  "stat-value": [B.statValueNarrow],
  "easy-dl": [B.descriptionListBorderedRow, B.descriptionListHorizontalRow, B.descriptionListTwoColumns, B.descriptionListHorizontalTwoColumns],
  "settings-group": [B.settingsGroupTwoColumns],
  "easy-field": [B.fieldStartTwoColumns],
  calendar: [B.calendarAside],
  "calendar-months": Object.values(B.calendarMonths),
  "": [B.choiceGrid.two, B.choiceGrid.many],
};

function allowedValues(kind: QueryKind, name: string, source: "css" | "class"): readonly number[] {
  if (kind === "media") return VIEWPORT_VALUES;
  if (name === "workspace") return source === "class" ? [...WORKSPACE_VALUES, B.repeatableRowsXs] : WORKSPACE_VALUES;
  return CONTAINER_VALUES[name] ?? [];
}

interface AtRule {
  kind: QueryKind;
  name: string;
  prelude: string;
}

/** 样式表里每个 `@media` / `@container` 的条件部分(`{` 之前)。 */
function atRules(css: string): AtRule[] {
  return [...css.matchAll(/@(media|container)\s+([^{;]+)\{/g)].map((match) => {
    const kind = match[1] as QueryKind;
    const prelude = (match[2] ?? "").trim();
    const name = kind === "container" && !prelude.startsWith("(") ? (prelude.split(/\s+/)[0] ?? "") : "";
    return { kind, name, prelude };
  });
}

/** 条件里的所有带单位数值(`48rem` / `30px` / `10.5rem`);任何语法写法(含范围、反向范围)都会被找出来。 */
function dimensions(prelude: string): { value: number; unit: string }[] {
  return [...prelude.matchAll(/(?<![\w.-])(-?\d*\.?\d+)([a-z%]+)/g)].map((match) => ({ value: Number(match[1]), unit: match[2] ?? "" }));
}

/** Tailwind 任意值断点变体:`min-[..]` / `max-[..]`(视口)、`@min-[..]` / `@max-[..]` / `@[..]`(容器,可带 `/名字`)。 */
const ARBITRARY_VARIANT = /(?<![\w-])(?:(@)(?:(?:min|max)-)?|(?:min|max)-)\[(-?\d*\.?\d+)([a-z%]+)\](?:\/([\w-]+))?:/g;

describe("BREAKPOINTS_REM 表", () => {
  it("每一组都按升序排列", () => {
    for (const group of [BREAKPOINTS_REM.viewport, BREAKPOINTS_REM.workspace]) {
      const values = Object.values(group);
      expect(values).toEqual([...values].sort((a, b) => a - b));
    }
    const columns = BREAKPOINTS_REM.filterColumns.map(([rem]) => rem);
    expect(columns).toEqual([...columns].sort((a, b) => a - b));
  });

  it("JS 常量与查询串都从表推导", () => {
    expect(PHONE_MEDIA_QUERY).toBe(belowWidthQuery(BREAKPOINTS_REM.viewport.md));
    expect(DESKTOP_MEDIA_QUERY).toBe(minWidthQuery(BREAKPOINTS_REM.viewport.md));
    expect(SIDEBAR_NARROW_QUERY).toBe(belowWidthQuery(BREAKPOINTS_REM.viewport.xl));
    expect(PHONE_MEDIA_QUERY).toBe("not all and (min-width: 48rem)");
    expect(SIDEBAR_NARROW_QUERY).toBe("not all and (min-width: 80rem)");
  });

  it("Playwright 的 PHONE_MAX_WIDTH_PX = 手机断点按 16px 根字号换算后 - 1", () => {
    expect(PHONE_MAX_WIDTH_PX).toBe(remToPx(BREAKPOINTS_REM.viewport.md, 16) - 1);
    expect(PHONE_MAX_WIDTH_PX).toBe(767);
  });
});

describe("theme.css", () => {
  it("@theme 里的 --breakpoint-* 与视口表同值,且 3xl / 4xl 在表里", () => {
    const declared = [...theme.matchAll(/--breakpoint-([\w]+):\s*([\d.]+)rem/g)];
    expect(declared.map((match) => match[1])).toEqual(expect.arrayContaining(["3xl", "4xl"]));
    for (const [, name, rem] of declared) {
      expect(BREAKPOINTS_REM.viewport[name as keyof typeof BREAKPOINTS_REM.viewport], `--breakpoint-${name}`).toBe(Number(rem));
    }
  });

  it("每个工作区断点都有同值的 @custom-variant ws-*,且按升序声明", () => {
    const positions: number[] = [];
    for (const [name, rem] of Object.entries(BREAKPOINTS_REM.workspace)) {
      const pattern = new RegExp(`@custom-variant ws-${name} \\{\\s*@container workspace \\(width >= ${rem}rem\\) \\{\\s*@slot;`);
      const match = pattern.exec(theme);
      expect(match, `ws-${name} @ ${rem}rem`).not.toBeNull();
      positions.push(match?.index ?? -1);
    }
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it("侧栏 auto 档的嵌套媒体查询 = 桌面查询 + SIDEBAR_NARROW_QUERY", () => {
    const nested = new RegExp(`@media ${escape(DESKTOP_MEDIA_QUERY)} \\{\\s*@media ${escape(SIDEBAR_NARROW_QUERY)} \\{`);
    expect(theme).toMatch(nested);
  });

  it("StatCard 趋势图列容器阈值取自表", () => {
    expect(theme).toContain(`@container easy-stat-trend (width < ${BREAKPOINTS_REM.statTrendMin}rem)`);
  });

  it("DescriptionList 自身尺寸容器 + dl-row / dl-2col 变体的阈值取自表,且按升序声明", () => {
    expect(theme).toMatch(/\.easy-dl\s*\{\s*container:\s*easy-dl\s*\/\s*inline-size;/);
    const variant = (name: string, rem: number) => new RegExp(`@custom-variant ${name} \\{\\s*@container easy-dl \\(width >= ${rem}rem\\) \\{\\s*@slot;`);
    const row = variant("dl-row", BREAKPOINTS_REM.descriptionListBorderedRow).exec(theme);
    const hrow = variant("dl-hrow", BREAKPOINTS_REM.descriptionListHorizontalRow).exec(theme);
    const two = variant("dl-2col", BREAKPOINTS_REM.descriptionListTwoColumns).exec(theme);
    const htwo = variant("dl-h2col", BREAKPOINTS_REM.descriptionListHorizontalTwoColumns).exec(theme);
    for (const match of [row, hrow, two, htwo]) expect(match).not.toBeNull();
    expect(row!.index).toBeLessThan(hrow!.index);
    expect(hrow!.index).toBeLessThan(two!.index);
    expect(two!.index).toBeLessThan(htwo!.index);
  });

  it("没有覆盖 Tailwind 的容器宽度:ChoiceList 的 @md / @lg 仍是缺省 28 / 32rem", () => {
    expect(theme).not.toMatch(/--container-(?:md|lg)\s*:/);
    expect(BREAKPOINTS_REM.choiceGrid).toEqual({ two: 28, many: 32 });
    const choice = readFileSync(join(SRC, "primitives", "choice-list.tsx"), "utf8");
    expect(choice).toContain("@md:grid-cols-2");
    expect(choice).toContain("@lg:grid-cols-3");
  });
});

describe("所有样式表的宽度查询", () => {
  it("print.css 的手机画布查询 = 手机查询", () => {
    expect(print).toContain(`@media ${PHONE_MEDIA_QUERY} {`);
  });

  it("每个 @media / @container 条件里的数值:必须 rem、且属于该查询所在的组", () => {
    let checked = 0;
    for (const file of cssFiles) {
      const css = stripCssComments(readFileSync(file, "utf8"));
      for (const { kind, name, prelude } of atRules(css)) {
        const where = `${file}: @${kind} ${prelude}`;
        // 写了宽度却解析不出数值(var()、calc()、未知写法)→ 响亮地失败,而不是悄悄放过
        const dims = dimensions(prelude);
        if (/width|inline-size/.test(prelude)) expect(dims.length, `${where} 解析不出宽度数值`).toBeGreaterThan(0);
        expect(prelude, `${where} 不许 device-width`).not.toMatch(/device-(?:width|height)/);
        // @media 只用 Level 3 语法(min- / max- 前缀),与 JS 共用同一条查询串;@container 可以用范围语法
        if (kind === "media") expect(prelude, `${where} @media 不用范围语法`).not.toMatch(/[<>=]/);
        const allowed = allowedValues(kind, name, "css");
        for (const { value, unit } of dims) {
          checked += 1;
          expect(unit, `${where} 不许写 ${unit},请用 rem`).toBe("rem");
          expect(allowed.includes(value), `${where}:${value}rem 不在 BREAKPOINTS_REM 的 ${kind === "media" ? "viewport" : `容器「${name}」`} 组里`).toBe(true);
        }
      }
    }
    expect(checked).toBeGreaterThan(8);
  });

  it("解析器认得各种写法:范围 / 反向范围 / 双向范围 / px / 逻辑属性", () => {
    const found = (css: string) => atRules(css).flatMap((rule) => dimensions(rule.prelude).map((dim) => `${dim.value}${dim.unit}`));
    expect(found("@media (min-width: 48rem) {}")).toEqual(["48rem"]);
    expect(found("@container workspace (width >= 30rem) {}")).toEqual(["30rem"]);
    expect(found("@container (30rem <= width) {}")).toEqual(["30rem"]);
    expect(found("@container (30rem <= width < 40rem) {}")).toEqual(["30rem", "40rem"]);
    expect(found("@container (min-inline-size: 20rem) {}")).toEqual(["20rem"]);
    expect(found("@media (max-width: 767px) {}")).toEqual(["767px"]);
    expect(found("@media (min-width: .5rem) {}")).toEqual(["0.5rem"]);
  });
});

describe("antd 屏幕 token", () => {
  it("xs…xxxl 与 Tailwind 同档(16px 根字号):md 768 / xl 1280", () => {
    // screenXS 保持 antd 缺省的 480px(Calendar / BackTop 阈值),不随 xsMax 一起挪到 639
    expect(ANTD_SCREEN_TOKEN.screenXS).toBe(480);
    expect(ANTD_SCREEN_TOKEN.screenXSMax).toBe(639);
    expect(ANTD_SCREEN_TOKEN.screenSM).toBe(640);
    expect(ANTD_SCREEN_TOKEN.screenMD).toBe(768);
    expect(ANTD_SCREEN_TOKEN.screenLG).toBe(1024);
    expect(ANTD_SCREEN_TOKEN.screenXL).toBe(1280);
    expect(ANTD_SCREEN_TOKEN.screenXXL).toBe(1536);
    expect(ANTD_SCREEN_TOKEN.screenXXXL).toBe(1920);
  });

  it("满足 antd 的 validateBreakpoints 约束:Min ≤ 值 ≤ Max ≤ 下一档 Min", () => {
    const names = ["XS", "SM", "MD", "LG", "XL", "XXL", "XXXL"] as const;
    const token = ANTD_SCREEN_TOKEN as unknown as Record<string, number>;
    names.forEach((name, index) => {
      expect(token[`screen${name}Min`]).toBeLessThanOrEqual(token[`screen${name}`] ?? 0);
      const next = names[index + 1];
      if (!next) return;
      expect(token[`screen${name}`]).toBeLessThanOrEqual(token[`screen${name}Max`] ?? 0);
      expect(token[`screen${name}Max`]).toBeLessThanOrEqual(token[`screen${next}Min`] ?? 0);
    });
  });

  it("EASY_ANTD_THEME_TOKEN 带上它们", () => {
    expect(EASY_ANTD_THEME_TOKEN).toMatchObject(ANTD_SCREEN_TOKEN);
  });
});

describe("src 的 JS 里没有字面量宽度查询", () => {
  const isSource = (file: string) => /\.(?:ts|tsx|mjs)$/.test(file) && !/\.test\.|test-utils|test-support|\.d\.m?ts$/.test(file);
  const sources = walk(SRC, isSource);

  it("只有 breakpoints.ts 可以写 `(min-width: N)` 这类查询串(kit.mjs 不 import 库源码,另有测试核对)", () => {
    const offenders = sources
      .filter((file) => file !== join(SRC, "breakpoints.ts"))
      .filter((file) => /\(\s*(?:min|max)-width\s*:\s*\d|\(\s*width\s*[<>]=?\s*[\d.]+(?:px|r?em)/.test(readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("Tailwind 任意值断点变体必须是 rem,且按组在表里(视口 → viewport;容器 → 该容器名下的值)", () => {
    const seen = new Set<string>();
    for (const file of sources) {
      for (const match of readFileSync(file, "utf8").matchAll(ARBITRARY_VARIANT)) {
        const [raw, container, value, unit, name = ""] = match;
        const kind: QueryKind = container ? "container" : "media";
        const where = `${file}: ${raw}`;
        expect(unit, `${where} 不许写 ${unit},请用 rem`).toBe("rem");
        expect(allowedValues(kind, name, "class").includes(Number(value)), `${where} 不在 BREAKPOINTS_REM 的对应组里`).toBe(true);
        seen.add(`${kind}:${name}:${value}`);
      }
    }
    // 与 CLASS_BREAKPOINTS 清单一一对应:源码里多一处没登记的手写断点、或清单里登记了源码没用的,都失败
    const registered = CLASS_BREAKPOINTS.map(({ container, rem }) => `${container ? "container" : "media"}:${container ?? ""}:${rem}`);
    expect(new Set(registered).size, "CLASS_BREAKPOINTS 不许重复").toBe(registered.length);
    expect([...seen].sort()).toEqual([...registered].sort());
  });
});

describe("宽度查询的清单与推导", () => {
  it("清单里的类名断点都取自表(StatCard 数值 / RepeatableRows xs / 表单栅格的列档)", () => {
    expect(CLASS_BREAKPOINTS).toEqual(
      expect.arrayContaining([
        { container: "stat-value", rem: B.statValueNarrow },
        { container: "workspace", rem: B.repeatableRowsXs },
        { container: "workspace", rem: B.workspace.sm },
        { container: "settings-group", rem: B.settingsGroupTwoColumns },
      ]),
    );
  });

  it("表单栅格:30rem 起一定有 2 列(跨 2 列不需要保底档),2xl 抽屉正文(≈ 51–57.5rem)三档行距都是 4 列", () => {
    expect(2 * FORM_COLUMN_MIN_REM + FORM_GRID_WIDEST_GAP_REM).toBeLessThanOrEqual(B.workspace.sm);
    const columns = (widthRem: number, gapRem: number) => Math.floor((widthRem + gapRem) / (FORM_COLUMN_MIN_REM + gapRem));
    for (const gapPx of [DENSITY_SCALE.compact.gapMd, DENSITY_SCALE.cozy.gapMd, DENSITY_SCALE.comfortable.gapMd]) {
      for (const widthPx of [820, 880, 920]) expect(columns(widthPx / 16, gapPx / 16), `${widthPx}px / G ${gapPx}px`).toBe(4);
    }
  });

  it("最宽间距是真上限:gap 档的兜底像素与 theme.css 各「行距」档的 --ui-gap-* 都不超过它", () => {
    const fallbackPx = Object.values(FORM_GRID_GAP_VAR).map((value) => Number(/,(\d+)px\)/.exec(value)?.[1]));
    expect(fallbackPx.every((px) => px > 0)).toBe(true);
    const themePx = [...theme.matchAll(/--ui-gap-(?:sm|md|lg):\s*(\d+)px/g)].map((match) => Number(match[1]));
    expect(themePx.length).toBeGreaterThan(0);
    for (const px of [...fallbackPx, ...themePx]) expect(px / 16).toBeLessThanOrEqual(FORM_GRID_WIDEST_GAP_REM);
  });

  it("宿主改写 --form-col 的上限 14rem(form-grid-frame 文档):2 × 14 + 最宽间距仍 ≤ 30rem,「≥ 30rem 一定有 2 列」不破", () => {
    expect(2 * 14 + FORM_GRID_WIDEST_GAP_REM).toBeLessThanOrEqual(B.workspace.sm);
    expect(2 * 14.5 + FORM_GRID_WIDEST_GAP_REM).toBeGreaterThan(B.workspace.sm);
  });

  it("巡检 field-start-control 的控件列下限与 FIELD_START_CONTROL_MIN_REM 同值(audits-forms.mjs 在浏览器里跑,不能 import)", () => {
    const audit = readFileSync(join(SRC, "testing-playwright", "audits-forms.mjs"), "utf8");
    expect(Number(/const CONTROL_MIN_REM = ([\d.]+);/.exec(audit)?.[1])).toBe(FIELD_START_CONTROL_MIN_REM);
  });

  it("Field start 并排档由内容推导:最宽标签列 + 间距 + 控件列最小宽;theme.css 的 field-cols 变体与之同值", () => {
    expect(B.fieldStartTwoColumns).toBe(FIELD_START_LABEL_MAX_REM + FIELD_START_GAP_REM + FIELD_START_CONTROL_MIN_REM);
    expect(theme).toContain(`@container easy-field (width >= ${B.fieldStartTwoColumns}rem)`);
    // 手机宽度的工作区仍堆叠:并排还要求工作区 ≥ ws-sm
    expect(theme).toMatch(new RegExp(`@custom-variant field-cols \\{\\s*@container workspace \\(width >= ${B.workspace.sm}rem\\)`));
  });

  it("SettingsGroup 两栏档由内容推导:左栏最小宽 + 间距 + 右栏最小宽;右栏放得下卡片内边距 + 表单栅格手机档", () => {
    expect(B.settingsGroupTwoColumns).toBe(SETTINGS_GROUP_HEADING_MIN_REM + SETTINGS_GROUP_GAP_REM + SETTINGS_GROUP_CONTENT_MIN_REM);
    // lg 卡片内边距 2 × 1.25rem + 1px 边框之后仍 ≥ 30rem(FormGrid / ToggleGrid 的手机单列档)
    expect(SETTINGS_GROUP_CONTENT_MIN_REM - 2 * 1.25 - 2 / 16).toBeGreaterThanOrEqual(B.workspace.sm);
  });

  it("DescriptionList 两列档由内容推导:两列最小宽 + 最宽列间距 + 余量;不走工作区档", () => {
    // 最宽列间距取自清单 md 档的列缝变量(`--ui-desc-col-gap`)在三档「行距」里最宽的那一档,不是第二份手写数字
    const classes = readFileSync(join(SRC, "primitives", "description-list-classes.ts"), "utf8");
    expect(classes).toContain("gap-x-[var(--ui-desc-col-gap,24px)]");
    const widestPx = Math.max(DENSITY_SCALE.compact.descColGap, DENSITY_SCALE.cozy.descColGap, DENSITY_SCALE.comfortable.descColGap);
    expect(DESCRIPTION_LIST_WIDEST_GAP_REM).toBe(widestPx / 16);
    expect(B.descriptionListTwoColumns).toBe(2 * DESCRIPTION_LIST_MIN_COLUMN_REM + DESCRIPTION_LIST_WIDEST_GAP_REM + DESCRIPTION_LIST_COLUMN_MARGIN_REM);
    // 规格表名值左右排:名格取自类名 w-32(8rem),加值格最小宽;低于两列档(单列规格表在窄侧栏里也左右排)
    expect(classes).toContain("dl-row:w-32");
    expect(DESCRIPTION_LIST_LABEL_CELL_REM).toBe(32 * 0.25);
    expect(B.descriptionListBorderedRow).toBe(DESCRIPTION_LIST_LABEL_CELL_REM + DESCRIPTION_LIST_MIN_VALUE_REM);
    expect(B.descriptionListBorderedRow).toBeLessThan(B.descriptionListTwoColumns);
    // 横排:名左值右档 = 名列 + 间距 + 值列最小宽;两列档 = 两个完整项 + 最宽列间距 + 余量(值列不被挤到 ≈ 6rem)
    expect(classes).toContain("dl-hrow:w-[var(--description-label-width,8rem)]");
    expect(classes).toContain("dl-hrow:gap-x-4");
    expect(DESCRIPTION_LIST_HORIZONTAL_GAP_REM).toBe(4 * 0.25);
    expect(B.descriptionListHorizontalRow).toBe(DESCRIPTION_LIST_HORIZONTAL_LABEL_REM + DESCRIPTION_LIST_HORIZONTAL_GAP_REM + DESCRIPTION_LIST_HORIZONTAL_MIN_VALUE_REM);
    expect(B.descriptionListHorizontalTwoColumns).toBe(
      2 * B.descriptionListHorizontalRow + DESCRIPTION_LIST_WIDEST_GAP_REM + DESCRIPTION_LIST_COLUMN_MARGIN_REM,
    );
    // 两列只看清单自己的宽:类名里不再出现工作区变体
    expect(classes).not.toMatch(/\bws-(?:sm|md|lg|xl|2xl):/);
  });

  it("扫描器认得各种写法", () => {
    const hits = (text: string) => [...text.matchAll(ARBITRARY_VARIANT)].map((match) => match[0]);
    expect(hits("max-[767px]:hidden")).toEqual(["max-[767px]:"]);
    expect(hits("min-[48rem]:flex @min-[20rem]/workspace:grid @max-[12rem]/stat-value:text-xs @[30rem]:block")).toEqual([
      "min-[48rem]:",
      "@min-[20rem]/workspace:",
      "@max-[12rem]/stat-value:",
      "@[30rem]:",
    ]);
    expect(hits("min-h-[48rem] grid-cols-[1fr] supports-[margin-top:1lh]:mt-1")).toEqual([]);
  });
});

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

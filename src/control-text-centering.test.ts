/**
 * 用户风险:筛选行里的年份 / 日期框、下拉、数字框,文字在控件盒里偏上或偏下(行盒没居中、行高随字号漂移)。
 * theme.css 有一块专管「控件文字垂直居中」:全部指针、sm / md / lg,行盒高度是确定的像素值,并与粗指针块取值一致。
 * 这里读样式表核对那一块的规则(几何本身由巡检 `control-text-vertical` 在真实浏览器里量)。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { CONTROL, TYPE_SCALE } from "./tokens";

const raw = readFileSync(join(import.meta.dirname, "theme.css"), "utf8");
const START = raw.indexOf("控件文字垂直居中");
const BLOCK_OPEN = raw.indexOf("@layer components {", START);
/** 该块的规则正文:从 `@layer components {` 到与之配对的 `}`。 */
function layerBody(): string {
  let depth = 0;
  for (let i = BLOCK_OPEN; i < raw.length; i += 1) {
    if (raw[i] === "{") depth += 1;
    else if (raw[i] === "}") {
      depth -= 1;
      if (depth === 0) return raw.slice(raw.indexOf("{", BLOCK_OPEN) + 1, i);
    }
  }
  throw new Error("unbalanced block");
}
const body = START >= 0 && BLOCK_OPEN >= 0 ? layerBody() : "";

/** 选择器(逗号分隔的任意一项,按空白归一)恰为 `selector` 的规则的声明。 */
function declarations(selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const match of body.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = (match[1] ?? "").split(",").map((item) => item.replace(/\s+/g, " ").trim());
    if (!selectors.includes(selector)) continue;
    for (const line of (match[2] ?? "").split(";")) {
      const [name, ...rest] = line.split(":");
      if (name?.trim() && rest.length > 0) out[name.trim()] = rest.join(":").trim();
    }
  }
  return out;
}

const LINE = "var(--easy-control-text-line)";

describe("theme.css 控件文字垂直居中块", () => {
  it("是单独一块、在 components 层(压过 @layer antd),不包在任何媒体查询里(全部指针)", () => {
    expect(START).toBeGreaterThan(0);
    expect(raw.split("控件文字垂直居中")).toHaveLength(2);
    expect(body).not.toContain("@media");
    expect(body).not.toContain("pointer");
  });

  it("行盒是确定的像素值:sm / md 取正文行高,lg 取 body-plus 行高,与令牌同值", () => {
    for (const root of [".ant-picker", ".ant-select-single:not(.ant-select-customize)", ".ant-input-number"]) {
      expect(declarations(root)["--easy-control-text-line"]).toBe(`var(--text-size-body-lh, ${TYPE_SCALE.body.lineHeight}px)`);
    }
    for (const root of [".ant-picker-large", ".ant-select-lg.ant-select-single:not(.ant-select-customize)", ".ant-input-number-lg"]) {
      expect(declarations(root)["--easy-control-text-line"]).toBe(`var(--text-size-body-plus-lh, ${TYPE_SCALE.bodyPlus.lineHeight}px)`);
    }
    expect(raw).toContain(`--text-size-body-lh: ${TYPE_SCALE.body.lineHeight}px;`);
    expect(raw).toContain(`--text-size-body-plus-lh: ${TYPE_SCALE.bodyPlus.lineHeight}px;`);
  });

  it("日期框 / 区间:根与输入槽按交叉轴居中,输入框高度 = 行高且不带上下内边距,分隔符与后缀图标同一条中线", () => {
    expect(declarations(".ant-picker")["align-items"]).toBe("center");
    expect(declarations(".ant-picker .ant-picker-input")).toMatchObject({ "align-items": "center", "align-self": "center" });
    expect(declarations(".ant-picker .ant-picker-input > input")).toEqual({ height: LINE, "padding-block": "0", "line-height": LINE });
    expect(declarations(".ant-picker .ant-picker-range-separator")["align-self"]).toBe("center");
    expect(declarations(".ant-picker .ant-picker-suffix")["align-self"]).toBe("center");
  });

  it("单选 Select 的内容层居中、行高同值;数字框输入行高同值(盒高仍由 antd 尺寸变量给,不写 height)", () => {
    expect(declarations(".ant-select-single:not(.ant-select-customize) .ant-select-content")).toEqual({ "align-self": "center", "line-height": LINE });
    expect(declarations(".ant-input-number .ant-input-number-input")).toEqual({ "line-height": LINE });
    expect(body).not.toContain("ant-select-multiple");
    // 逐条规则核对:凡选择器涉及数字框的规则都不声明 height / min-height(`line-height` 不算)。
    for (const match of body.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!(match[1] ?? "").includes("ant-input-number")) continue;
      const names = (match[2] ?? "").split(";").map((line) => line.split(":")[0]?.trim());
      expect(names).not.toContain("height");
      expect(names).not.toContain("min-height");
    }
  });

  it("半高档(easy-size-2xs)的行盒取 micro 行高,本块不写它的盒高", () => {
    for (const root of [".ant-input.easy-size-2xs", ".ant-input-affix-wrapper.easy-size-2xs", ".ant-input-number.easy-size-2xs"]) {
      expect(declarations(root)).toEqual({ "--easy-control-text-line": `var(--text-size-micro-lh, ${TYPE_SCALE.micro.lineHeight}px)` });
    }
    expect(raw).toContain(`--text-size-micro-lh: ${TYPE_SCALE.micro.lineHeight}px;`);
  });

  it("与粗指针块取值一致(触屏 16px 字号下同一行盒),本块不写密度变量", () => {
    const coarse = raw.slice(raw.indexOf("@media (pointer: coarse) {\n  :where(input, select, textarea)"));
    expect(coarse).toMatch(/\.ant-picker-input > input \{\s*line-height: 22px;/);
    expect(coarse).toMatch(/\.ant-picker-large \.ant-picker-input > input \{\s*line-height: 24px;/);
    expect(body).not.toContain("--ui-");
  });
});

describe("theme.css 半高控件块(0.56.0)", () => {
  const start = raw.indexOf("半高控件(0.56.0)");
  const half = raw.slice(raw.indexOf("@layer components {", start), raw.indexOf("/* GuideTour", start));

  it("只在细指针下生效:粗指针(触屏 16px 字号)回到 small 的 24px", () => {
    expect(start).toBeGreaterThan(0);
    expect(half).toContain("@media not all and (pointer: coarse) {");
    expect(half).not.toContain("--ui-");
  });

  it("盒高 = CONTROL.height2XS,无上下内边距,输入行盒 = 行高变量,文字 micro,数字框无增减按钮", () => {
    expect(half).toMatch(new RegExp(`\\.ant-input-number\\.easy-size-2xs \\{[^}]*height: ${CONTROL.height2XS}px;[^}]*padding-block: 0;`));
    expect(half).toMatch(/\.ant-input-number\.easy-size-2xs \.ant-input-number-input \{[^}]*height: var\(--easy-control-text-line\);[^}]*padding: 0;/);
    expect(half).toMatch(/\.ant-input-affix-wrapper\.easy-size-2xs > input\.ant-input,/);
    expect(half).toContain(`font-size: var(--text-size-micro, ${TYPE_SCALE.micro.size}px);`);
    expect(half).toMatch(/\.ant-input-number\.easy-size-2xs \.ant-input-number-actions \{\s*display: none;/);
  });

  it("带前后置标签的输入组(根类在 `.ant-input-group-wrapper` 上):输入框与标签格同为 16px;显式 controls 时悬停不为按钮让出后缀右距", () => {
    expect(half).toContain(".ant-input-group-wrapper.easy-size-2xs .ant-input-group > .ant-input,");
    expect(half).toContain(".ant-input-group-wrapper.easy-size-2xs .ant-input-group-addon,");
    expect(half).toMatch(/\.ant-input-number\.easy-size-2xs:hover:not\(\.ant-input-number-without-controls\) \.ant-input-number-suffix \{\s*margin-inline-end: 0;/);
    expect(declarations(".ant-input-group-wrapper.easy-size-2xs")).toEqual({ "--easy-control-text-line": `var(--text-size-micro-lh, ${TYPE_SCALE.micro.lineHeight}px)` });
  });
});

// @vitest-environment happy-dom
/**
 * 用户风险:日历矩阵里每个周一行带 `eui-row-divider`,框选跨过周一时那一行的选中格没有淡底也没有描边,
 * 用户以为周一「选不中」。根因是分割线规则与 `.easy-range-cell` 各写一个 `box-shadow`,特异度高的分割线整条盖掉框选。
 * happy-dom 不做真实层叠,这里钉住 table.css 的结构:单元格 `box-shadow` 只有一处声明,
 * 它同时带框选图层与三条分割线图层,并且命中「周一行里的选中格」「带竖分割线的选中格」「普通选中格」。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "table.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

interface Rule {
  selector: string;
  body: string;
}

/** 扁平地取出所有带 `box-shadow` 声明的规则(`@layer` / `@media` 外壳不算规则,伪元素规则单独标出)。 */
function shadowRules(): Rule[] {
  const rules: Rule[] = [];
  const pattern = /([^{}]+)\{([^{}]*)\}/g;
  for (const match of css.matchAll(pattern)) {
    const selector = match[1]!.replace(/@(layer|media)[^{]*$/, "").trim();
    const body = match[2]!;
    if (/(^|[\s;])box-shadow\s*:/.test(body)) rules.push({ selector, body });
  }
  return rules;
}

const COMPOSED = shadowRules().filter((rule) => rule.selector.includes(".easy-range-cell"));

afterEach(() => {
  document.body.innerHTML = "";
});

describe("table.css — 框选与分割线叠在同一条 box-shadow 上", () => {
  it("碰到 `.easy-range-cell` 的 box-shadow 声明只有一处,且同时合成框选图层与三条分割线图层", () => {
    expect(COMPOSED).toHaveLength(1);
    const body = COMPOSED[0]!.body;
    expect(body).toContain("var(--easy-range-shadow, 0 0 transparent)");
    for (const layer of ["--eui-divider-top", "--eui-divider-start", "--eui-divider-end"]) expect(body).toContain(`var(${layer}, 0 0 transparent)`);
    // 框选在最前面 = 画在最上层:描边盖住分割线,不是被分割线盖住。
    expect(body.indexOf("--easy-range-shadow")).toBeLessThan(body.indexOf("--eui-divider-top"));
  });

  it("没有任何别的规则给分割线的单元格单独声明 box-shadow(否则又会整条覆盖这一条)", () => {
    const dividerRules = shadowRules().filter((rule) => rule.selector.includes("eui-row-divider") || rule.selector.includes("eui-col-divider"));
    expect(dividerRules).toEqual(COMPOSED);
  });

  it("`.easy-range-cell` 自己只设图层变量:四条内阴影边 + 淡底都在 `--easy-range-shadow` 里", () => {
    const at = css.indexOf("--easy-range-shadow:");
    expect(at).toBeGreaterThan(-1);
    const layer = css.slice(at, css.indexOf(";", at));
    expect(layer.match(/inset /g)).toHaveLength(5);
    expect(layer).toContain("var(--easy-range-tint)");
  });

  it("合成规则的选择器命中周一行里的选中格、带竖分割线的选中格、普通选中格", () => {
    const selector = COMPOSED[0]!.selector;
    document.body.innerHTML = `<div class="eui-table"><table><tbody class="ant-table-tbody">
      <tr class="ant-table-row eui-row-divider"><td id="monday" class="ant-table-cell easy-range-cell"></td></tr>
      <tr class="ant-table-row"><td id="vertical" class="ant-table-cell eui-col-divider-end easy-range-cell"></td><td id="plain" class="ant-table-cell easy-range-cell"></td><td id="unselected" class="ant-table-cell"></td></tr>
    </tbody></table></div><table><tbody><tr><td id="outside" class="easy-range-cell"></td></tr></tbody></table>`;
    const hit = Array.from(document.querySelectorAll(selector)).map((el) => el.id);
    expect(hit).toEqual(["monday", "vertical", "plain", "outside"]);
  });

  it("框选图层变量注册为不继承，嵌套在选中格里的分割线不沿用外层的框选", () => {
    expect(css).toMatch(/@property --easy-range-shadow \{ syntax: "\*"; inherits: false; \}/);
  });
});

/**
 * 用户风险:贴边列表正文区补回卡片内边距(0.87)后,表格若没被拉回卡片内缘,`list-flush-edge` 回归、表格左右各缩进 16px;
 * 反过来出血规则若命中嵌套在正文卡片 / 通栏块 / 表格里的表格,它们会被拉出自己的容器。
 * happy-dom 不算样式,这里钉住 theme.css 里那条规则的选择器:在典型 DOM 上查,看命中的正是正文里最外层的表格 / 卡片列表。
 */
// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "..", "theme.css"), "utf8");
const DECLARATION = "margin-inline: calc(-1 * var(--eui-list-inset, 0px));";

const RESET = "margin-inline: revert-layer;";

/** 声明了 `declaration` 的那条规则的选择器(规则前面是 `{` / `}` 或注释结尾)。 */
function selectorOf(declaration: string): string {
  const at = css.indexOf(declaration);
  const open = css.lastIndexOf("{", at);
  const start = Math.max(css.lastIndexOf("{", open - 1), css.lastIndexOf("}", open - 1), css.lastIndexOf("*/", open - 1) + 1);
  return css.slice(start + 1, open).trim();
}

/** 出血规则命中、且没被嵌套复位规则命中的元素 id。 */
function ids(): string[] {
  const reset = new Set(document.querySelectorAll(selectorOf(RESET)));
  return Array.from(document.querySelectorAll<HTMLElement>(selectorOf(DECLARATION)))
    .filter((el) => !reset.has(el))
    .map((el) => el.id);
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("theme.css 贴边列表正文的表格出血", () => {
  it("规则在 components 层,出血量就是正文区的 --eui-list-inset;嵌套复位写在其后", () => {
    expect(css).toContain(DECLARATION);
    expect(selectorOf(DECLARATION)).toMatch(/^\[data-part="template-body"\]\[data-inset\]/);
    expect(css.indexOf(RESET, css.indexOf(DECLARATION))).toBeGreaterThan(css.indexOf(DECLARATION));
    const at = css.indexOf(DECLARATION);
    const layer = css.lastIndexOf("@layer components {", at);
    expect(layer).toBeGreaterThan(-1);
    expect(css.slice(layer, at)).not.toMatch(/\n\}/);
  });

  it("命中正文里最外层的库表格 / antd Table / 卡片列表(穿过 TabPanel、KeepPreviousFrame 等包装层)", () => {
    document.body.innerHTML =
      '<div data-part="template-body" data-inset="true"><div data-part="keep-previous-frame"><div role="tabpanel">' +
      '<div id="t1" class="eui-table"><div class="ant-table-wrapper"></div></div></div></div>' +
      '<div id="t2" class="ant-table-wrapper"></div><div id="c1" data-part="cards-body"></div><p id="p1">共 3 条</p></div>';
    expect(ids()).toEqual(["t1", "t2", "c1"]);
  });

  it("不命中:没有内缩的正文区、正文里嵌套的卡片 / 通栏块 / 表格里的表格", () => {
    document.body.innerHTML = '<div data-part="template-body"><div id="t0" class="eui-table"></div></div>';
    expect(ids()).toEqual([]);
    document.body.innerHTML =
      '<div data-part="template-body" data-inset="true">' +
      '<div data-part="card"><div id="n1" class="eui-table"></div></div>' +
      '<div data-part="card-bleed" data-bleeds="true"><div id="n2" class="eui-table"></div></div>' +
      '<div id="t1" class="eui-table"><div class="ant-table-expanded-row"><div id="n3" class="eui-table"></div></div></div></div>';
    expect(ids()).toEqual(["t1"]);
  });
});

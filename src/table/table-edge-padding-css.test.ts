/**
 * 用户风险:紧凑 / 舒适档位下所有单元格左右都是 8px,首列表头贴着卡片边、末列数字贴着右沿;
 * 首末列加宽(紧凑表 12px、其余 16px)时又容易把 32px 的勾选列 / 展开列 / 拖柄列挤坏,或者表头与表体对不齐(滚动条占位格、虚拟表体)。
 * happy-dom 不算样式,这里钉住规则本身:用两条规则的选择器在典型表格 DOM 上查,看命中的正是首个 / 末个数据格。
 */
// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "table.css"), "utf8");
const block = css.slice(css.indexOf("Table edge gutters"));

/** 取声明了 `declaration` 的那条规则的选择器列表。 */
function selectorOf(declaration: string): string {
  const at = block.indexOf(declaration);
  const open = block.lastIndexOf("{", at);
  const previousEnd = Math.max(block.lastIndexOf("}", open), block.lastIndexOf("@layer components {", open) + "@layer components ".length);
  // 规则前的注释不属于选择器(cellPaddingInline 规则前有一段说明)。
  return block.slice(previousEnd + 1, open).replace(/\/\*[\s\S]*?\*\//g, "").trim();
}

const START = selectorOf("padding-inline-start: var(--eui-table-edge, 16px);");
const END = selectorOf("padding-inline-end: var(--eui-table-edge, 16px);");

function ids(selector: string): string[] {
  return Array.from(document.querySelectorAll<HTMLElement>(selector)).map((el) => el.id);
}

function table(head: string, body: string, root = "eui-table"): void {
  document.body.innerHTML = `<div class="${root}"><table><thead class="ant-table-thead"><tr>${head}</tr></thead><tbody class="ant-table-tbody">${body}</tbody></table></div>`;
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("table.css 首末列边距", () => {
  it("边距变量:缺省 16px,紧凑表(antd small)12px", () => {
    expect(block).toMatch(/\.eui-table \.ant-table \{\s*--eui-table-edge: 16px;\s*\}/);
    expect(block).toMatch(/\.eui-table \.ant-table\.ant-table-small \{\s*--eui-table-edge: 12px;\s*\}/);
  });

  it("普通表:首列表头 / 表体拿起始 16px,末列拿结束 16px;中间列不动", () => {
    table('<th id="h1">名称</th><th id="h2">金额</th><th id="h3">操作</th>', '<tr class="ant-table-row"><td id="b1"></td><td id="b2"></td><td id="b3"></td></tr>');
    expect(ids(START)).toEqual(["h1", "b1"]);
    expect(ids(END)).toEqual(["h3", "b3"]);
  });

  it("勾选列 / 展开列 / 拖柄列在前:它们保持 8px,紧跟其后的数据格拿 16px", () => {
    table(
      '<th id="hs" class="ant-table-selection-column"></th><th id="hx" class="eui-expand-column"></th><th id="h1">名称</th><th id="h2">金额</th>',
      '<tr class="ant-table-row"><td id="bs" class="ant-table-selection-column"></td><td id="bx" class="eui-expand-column"></td><td id="b1"></td><td id="b2"></td></tr>',
    );
    expect(ids(START)).toEqual(["h1", "b1"]);
    table('<th id="hd" data-part="sort-column"></th><th id="h1">名称</th>', '<tr class="ant-table-row"><td id="bd" data-part="sort-column"></td><td id="b1"></td></tr>');
    expect(ids(START)).toEqual(["h1", "b1"]);
    table('<th id="he" class="ant-table-row-expand-icon-cell"></th><th id="h1">名称</th>', '<tr class="ant-table-row"><td id="be" class="ant-table-row-expand-icon-cell"></td><td id="b1"></td></tr>');
    expect(ids(START)).toEqual(["h1", "b1"]);
  });

  it("纵向滚动的表头:末格是滚动条占位,结束 16px 给它前面的数据格", () => {
    table('<th id="h1">名称</th><th id="h2">金额</th><th id="hb" class="ant-table-cell-scrollbar"></th>', '<tr class="ant-table-row"><td id="b1"></td><td id="b2"></td></tr>');
    expect(ids(END)).toEqual(["h2", "b2"]);
  });

  it("展开详情行、空状态行不加;虚拟表体与合计行同样加", () => {
    table('<th id="h1">名称</th>', '<tr class="ant-table-expanded-row"><td id="detail"></td></tr><tr class="ant-table-placeholder"><td id="empty"></td></tr>');
    expect(ids(START)).toEqual(["h1"]);
    document.body.innerHTML =
      '<div class="eui-table"><div class="ant-table-tbody-virtual"><div class="ant-table-row"><div id="v1" class="ant-table-cell"></div><div id="v2" class="ant-table-cell"></div></div></div>' +
      '<table><tfoot class="ant-table-summary"><tr><td id="s1"></td><td id="s2"></td></tr></tfoot></table></div>';
    expect(ids(START)).toEqual(["v1", "s1"]);
    expect(ids(END)).toEqual(["v2", "s2"]);
  });

  it("只在库自己的表格根 .eui-table 内生效:宿主原生 antd Table 不被匹配", () => {
    table('<th id="h1">名称</th>', '<tr class="ant-table-row"><td id="b1"></td></tr>', "ant-table-wrapper");
    expect(ids(START)).toEqual([]);
    expect(ids(END)).toEqual([]);
  });

  it("cellPaddingInline:只在 eui-table--cell-pad 根下改中间格,窄列不动,且写在边距规则之前(边距照旧压过它)", () => {
    const PAD = selectorOf("padding-inline: var(--eui-cell-pad, 8px);");
    table(
      '<th id="hs" class="ant-table-cell ant-table-selection-column"></th><th id="h1" class="ant-table-cell">日期</th><th id="h2" class="ant-table-cell">甲</th>',
      '<tr class="ant-table-row"><td id="bs" class="ant-table-cell ant-table-selection-column"></td><td id="b1" class="ant-table-cell"></td><td id="b2" class="ant-table-cell"></td></tr>',
      "eui-table eui-table--cell-pad",
    );
    expect(ids(PAD)).toEqual(["h1", "h2", "b1", "b2"]);
    // 首列同时命中边距规则:边距规则在后、选择器更具体,起始内边距仍是 --eui-table-edge。
    expect(ids(START)).toEqual(["h1", "b1"]);
    expect(block.indexOf("padding-inline: var(--eui-cell-pad, 8px);")).toBeLessThan(block.indexOf("padding-inline-start: var(--eui-table-edge, 16px);"));
    table('<th id="h1" class="ant-table-cell">日期</th>', '<tr class="ant-table-row"><td id="b1" class="ant-table-cell"></td></tr>');
    expect(ids(PAD)).toEqual([]);
  });

  it("带「antd 版本 / 为什么不是 token / 何时删除」三段注释,规则在 components 层", () => {
    const comment = block.slice(0, block.indexOf("*/"));
    expect(comment).toContain("1. antd version");
    expect(comment).toContain("2. not expressible as a token");
    expect(comment).toContain("3. remove when");
    expect(block.slice(block.indexOf("*/"))).toMatch(/^\*\/\s*@layer components \{/);
  });
});

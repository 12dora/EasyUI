/**
 * 用户风险:表格式编辑没有网格线 / 焦点格看不出来;合计行上露出拖柄可以拖;重复值隐藏靠重挂控件(丢焦点、丢输入)。
 * 钉住 `table.css` 里表格式编辑、合计行、重复值的规则:只按属性认,只调透明度 / 可见性,不碰挂载。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "table.css"), "utf8");
/** 每条表格式规则都排除嵌在里面的缺省外观表格。 */
const OWN = ':not([data-editable-variant="default"] *)';
const SHEET = '.eui-editable-table[data-editable-variant="sheet"] .eui-table';
const block = css.slice(css.indexOf("EditableTable spreadsheet look"));

function ruleOf(selector: string): string | null {
  const at = block.indexOf(selector);
  if (at < 0) return null;
  const open = block.indexOf("{", at);
  return block.slice(open + 1, block.indexOf("}", open));
}

describe("table.css — 表格式编辑", () => {
  it("只在 data-editable-variant=\"sheet\" 下画网格线、去掉编辑格内边距、焦点 / 错误画在格上", () => {
    expect(ruleOf(`${SHEET} :is(.ant-table-thead > tr > th, .ant-table-tbody > tr > td):not(:last-child)${OWN}`)).toContain("border-inline-end: 1px solid rgb(var(--hairline))");
    expect(ruleOf(`${SHEET} .ant-table-tbody > tr.ant-table-row > td[data-cell="editable"]${OWN} {`)).toContain("padding: 0;");
    expect(ruleOf(`td[data-cell="editable"]:focus-within${OWN}`)).toContain("box-shadow: inset 0 0 0 2px rgb(var(--amber));");
    expect(ruleOf(`[aria-invalid="true"])${OWN}`)).toContain("box-shadow: inset 0 0 0 1px rgb(var(--signal));");
  });

  it("行高 = 控件高:动作 / 拖柄格也去掉上下内边距;只读文字的内边距取 --eui-sheet-text-inset(与 ControlText 同源)", () => {
    expect(ruleOf(`td:is([data-cell="actions"], [data-part="sort-column"])${OWN}`)).toContain("padding-block: 0;");
    expect(ruleOf('[data-part="editable-slot"][data-cell-display])')).toContain("padding-inline: var(--eui-sheet-text-inset, 12px);");
  });

  it("右 / 居中对齐的列:编辑器的输入框文字跟着对齐(只在表格式外观里)", () => {
    expect(ruleOf(`[data-part="editable-cell"][data-align="right"]${OWN}`)).toContain("text-align: right;");
    expect(ruleOf(`:is([data-align="right"], [data-align="center"]) :is(input, textarea)${OWN}`)).toContain("text-align: inherit;");
    expect(css.slice(0, css.indexOf("EditableTable spreadsheet look"))).not.toContain("data-align");
  });

  it("所有表格式规则都排除嵌套的缺省外观表格", () => {
    // 每条规则的选择器 = 最后一个 `{` 前的那一行。
    const selectors = block
      .split("}")
      .filter((chunk) => chunk.includes("{"))
      .map((chunk) => chunk.slice(chunk.lastIndexOf("\n", chunk.lastIndexOf("{")), chunk.lastIndexOf("{")))
      .filter((selector) => selector.includes('[data-editable-variant="sheet"]'));
    expect(selectors.length).toBeGreaterThan(5);
    for (const selector of selectors) expect(selector).toContain(OWN);
  });

  it("行动作 / 拖柄只在悬停或焦点在行内时显示,且只调透明度(键盘仍可聚焦)", () => {
    expect(ruleOf(`:not(:hover, :focus-within) > td:is([data-cell="actions"], [data-part="sort-column"]) > *${OWN}`)).toContain("opacity: 0;");
    expect(block).toMatch(/@media \(hover: hover\) \{\s*\.eui-editable-table\[data-editable-variant="sheet"\][^{]*:not\(:hover, :focus-within\)/);
  });

  it("合计行不显示拖柄;重复值格平时透明,悬停 / 焦点在行内时显示", () => {
    expect(ruleOf('tr[data-row-kind="summary"] > td[data-part="sort-column"] > *')).toContain("visibility: hidden");
    expect(ruleOf('[data-repeat="same"]')).toContain("opacity: 0");
  });
});

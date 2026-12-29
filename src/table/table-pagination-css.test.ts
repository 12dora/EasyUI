/**
 * 用户风险:antd 的屏幕 token 与 Tailwind 对齐后(screenLG = 1024),分页在 iPad 横屏(1024)少了跳页省略项旁的页码;
 * 覆盖规则被改丢,或失去「版本 / 为什么不是 token / 何时删除」三段注释,下次升级 antd 没人知道能不能删。
 * happy-dom 不求值媒体查询,这里只钉住样式表里的规则与注释。
 */
// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "table.css"), "utf8");
const block = css.slice(css.indexOf("Pagination keeps the page numbers"));

describe("table.css pagination override", () => {
  it("放回 antd 在 ≤ screenLG 隐藏的两类页码项,限定在库自己的表格根 .eui-table 内、≥ md(48rem)", () => {
    expect(block).toMatch(/@media \(min-width: 48rem\) \{[\s\S]*?\.eui-table \.ant-table-wrapper \.ant-pagination \.ant-pagination-item-after-jump-prev,[\s\S]*?\.eui-table \.ant-table-wrapper \.ant-pagination \.ant-pagination-item-before-jump-next \{\s*display: inline-block;/);
  });

  it("每个选择器都以 .eui-table 开头:宿主原生 antd Table 不被匹配", () => {
    const rule = block.slice(block.indexOf("@media"), block.indexOf("}", block.indexOf("display: inline-block")));
    const selectors = rule.slice(rule.indexOf("{") + 1, rule.lastIndexOf("{")).split(",").map((x) => x.trim()).filter(Boolean);
    expect(selectors.length).toBe(2);
    for (const selector of selectors) {
      expect(selector.startsWith(".eui-table ")).toBe(true);
      // 原生 Table 的 DOM:根是 .ant-table-wrapper,外面没有 .eui-table。
      document.body.innerHTML = '<div class="ant-table-wrapper"><ul class="ant-pagination"><li class="ant-pagination-item-after-jump-prev"></li></ul></div>';
      expect(document.querySelector(selector)).toBeNull();
      document.body.innerHTML = '<div class="eui-table"><div class="ant-table-wrapper"><ul class="ant-pagination"><li class="ant-pagination-item-after-jump-prev ant-pagination-item-before-jump-next"></li></ul></div></div>';
      expect(document.querySelector(selector)).not.toBeNull();
    }
    document.body.innerHTML = "";
  });

  it("带「antd 版本 / 为什么不是 token / 何时删除」三段注释,且不改屏幕 token", () => {
    const comment = block.slice(0, block.indexOf("*/"));
    expect(comment).toContain("1. antd version");
    expect(comment).toContain("2. not expressible as a token");
    expect(comment).toContain("3. remove when");
    expect(comment).toContain("ANTD_SCREEN_TOKEN");
  });
});

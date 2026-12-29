import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// 文本层样式是 CSS 文本层面的约定,happy-dom 不算 ::selection,只能按文本锁住(同 theme-layers.test.ts);样式在 pdf-text-layer.css,不在 theme.css。
const theme = readFileSync(resolve(import.meta.dirname, "pdf-text-layer.css"), "utf8");
const start = theme.indexOf("/* ===== PDF TEXT LAYER");
const end = theme.indexOf("/* ===== /PDF TEXT LAYER ===== */");
const block = theme.slice(start, end);

/** 取块内以 `selector {` 开头的那条规则的声明体。 */
function declarations(selector: string): string {
  const at = block.indexOf(`\n${selector} {`);
  expect(at, `PDF TEXT LAYER 块中找不到 ${selector}`).toBeGreaterThan(-1);
  return block.slice(block.indexOf("{", at) + 1, block.indexOf("}", at));
}

describe("PDF 文本层 ::selection(选中文字重影)", () => {
  it("块存在", () => {
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
  });

  it("选中的文字保持透明,只画半透明底色:否则 UA 的 HighlightText 会把透明字画成实色,叠在画布字形上出现两份", () => {
    for (const selector of [".easy-pdf-text-layer ::selection", ".easy-pdf-text-layer ::-moz-selection"]) {
      const body = declarations(selector);
      expect(body, selector).toMatch(/color:\s*transparent;/);
      expect(body, selector).toMatch(/background:\s*rgb\(var\(--amber\)\s*\/\s*0\.25\);/);
    }
  });

  it("::selection 与 ::-moz-selection 各自一条规则:同一选择器列表里有不认识的伪元素会让整条作废", () => {
    expect(block).not.toMatch(/::selection\s*,/);
    expect(block).not.toMatch(/::-moz-selection\s*,/);
  });

  it("换行节点的选区不画底色", () => {
    expect(declarations(".easy-pdf-text-layer br::selection")).toMatch(/background:\s*transparent;/);
    expect(declarations(".easy-pdf-text-layer br::-moz-selection")).toMatch(/background:\s*transparent;/);
  });

  it("所有 span / br 的文字透明(含查找命中片段);命中片段留在文字流里,只有文字项绝对定位", () => {
    expect(declarations(".easy-pdf-text-layer :is(span, br)")).toMatch(/color:\s*transparent;/);
    expect(declarations(".easy-pdf-text-layer :is(span, br)")).not.toContain("position");
    expect(declarations(".easy-pdf-text-layer :is(span, br):not(.easy-pdf-hit)")).toMatch(/position:\s*absolute;/);
  });

  it("pdf.js 挂在 body 末尾的量字画布不占位:否则整页能向下滚过页脚", () => {
    const body = declarations(".hiddenCanvasElement");
    expect(body).toMatch(/display:\s*none;/);
    expect(body).toMatch(/position:\s*absolute;/);
  });

  it("查找命中保留高亮底色", () => {
    expect(declarations(".easy-pdf-text-layer .easy-pdf-hit")).toMatch(/background-color:\s*rgb\(var\(--amber\)\s*\/\s*0\.25\);/);
  });
});

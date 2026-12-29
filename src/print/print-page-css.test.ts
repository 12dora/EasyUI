import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cssString, pageCounterCss } from "./print-page-css";

describe("cssString", () => {
  it("转义反斜杠、引号与换行", () => {
    expect(cssString('a"b\\c')).toBe('"a\\"b\\\\c"');
    expect(cssString("一\n二")).toBe('"一\\A 二"');
  });
});

describe("pageCounterCss", () => {
  it("{page} {pages} → counter(),其余文字成字符串", () => {
    expect(pageCounterCss("第 {page} 页，共 {pages} 页")).toBe('"第 " counter(page) " 页，共 " counter(pages) " 页"');
    expect(pageCounterCss("{page} / {pages}")).toBe('counter(page) " / " counter(pages)');
    expect(pageCounterCss("Page {page} of {pages}")).toBe('"Page " counter(page) " of " counter(pages)');
  });
});

describe("print.css 具名页", () => {
  it("print.css 为四种组合各备一张具名页,并按 data 属性挂上", () => {
    const css = readFileSync(new URL("./print.css", import.meta.url), "utf8");
    for (const [name, size, margin] of [
      ["export-doc", "A4 portrait", "16mm 14mm"],
      ["export-doc-landscape", "A4 landscape", "16mm 14mm"],
      ["print-sheet", "A4 portrait", "0"],
      ["print-sheet-landscape", "A4 landscape", "0"],
    ]) {
      expect(css).toMatch(new RegExp(`@page ${name} \\{\\s*size: ${size};\\s*margin: ${margin};`));
      expect(css).toContain(`page: ${name};`);
    }
    expect(css).toContain('.eui-print-doc[data-variant="sheet"][data-orientation="landscape"] {\n    page: print-sheet-landscape;');
    expect(css.match(/!important;/g)).toHaveLength(1);
  });
});

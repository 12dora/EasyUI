import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// 级联层与无层兜底规则的契约:层序、哪些块在哪一层、无层规则的特异性。
// 这些都是 CSS 文本层面的约定,happy-dom 不算层叠,只能按文本锁住。
const theme = readFileSync(resolve(import.meta.dirname, "theme.css"), "utf8");
const layers = readFileSync(resolve(import.meta.dirname, "layers.css"), "utf8");

function ruleSelector(marker: string): string {
  const at = theme.indexOf(marker);
  expect(at, `theme.css 中找不到 ${marker}`).toBeGreaterThan(-1);
  return theme.slice(at, theme.indexOf("{", at)).trim();
}

describe("layers.css", () => {
  it("antd 层位于 base 与 components 之间", () => {
    expect(layers).toMatch(/@layer\s+theme,\s*base,\s*antd,\s*components,\s*utilities;/);
  });
});

describe("theme.css 无层兜底规则", () => {
  it("键盘焦点环:排除 antd 控件,排除列表包在 :where() 里,特异性为 0", () => {
    const selector = ruleSelector(":where(input, select, textarea, button, a, [tabindex]):not(:where(");
    expect(selector).toContain('[class^="ant-"]');
    expect(selector).toContain('[class*=" ant-"]');
    expect(selector).toContain(".ant-pagination input");
    // 富文本可编辑根节点(tabindex)由外框表现聚焦,不叠焦点环。
    expect(selector).toContain(".easy-rte-content");
    expect(selector).not.toMatch(/:not\((?!:where\()/);
  });

  it("原生输入框 reset 保持无层并排除 antd", () => {
    const at = theme.indexOf(":where(input, select, textarea):not(:where(");
    expect(at).toBeGreaterThan(-1);
    const before = theme.slice(0, at);
    const opened = (before.match(/@layer\s+[\w-]+\s*\{/g) ?? []).length;
    const depth = before.split("{").length - before.split("}").length;
    expect(depth, "reset 必须在顶层(无层)").toBe(0);
    expect(opened).toBeGreaterThan(0);
  });

  it("字号重置不碰 EasyUI 原生字段,且特异性为 0、排在粗指针 16px 块之前(触屏防放大仍压过它)", () => {
    const at = theme.indexOf(", [data-size])) {");
    expect(at).toBeGreaterThan(-1);
    const body = theme.slice(at, theme.indexOf("}", at));
    expect(body).toContain("font: inherit;");
    expect(theme.slice(theme.lastIndexOf("\n", at), at)).not.toMatch(/:not\((?!:where\()/);
    expect(theme.indexOf("@media (pointer: coarse) {", at)).toBeGreaterThan(at);
    const background = theme.slice(theme.indexOf(":where(input, select, textarea):not(:where("), at);
    expect(background).not.toContain("font: inherit");
  });

  it("焦点环与 reset 的 antd 排除列表一致,select reset 也在顶层", () => {
    const lists = [...theme.matchAll(/:not\(:where\(([^)]*\([^)]*\)[^)]*|[^)]*)\)\)/g)].map((m) => m[1]);
    const full = lists.filter((l) => l.includes(".ant-picker input"));
    expect(full.length).toBe(3);
    expect(full[0]).toBe(full[1]);
    expect(full[0]).toContain(".ant-mentions textarea");
    // 字号重置另多排除 EasyUI 原生字段(`data-size`):它们的字号归尺寸档工具类。
    expect(full[2]).toBe(`${full[0]}, [data-size]`);
    const at = theme.indexOf(":where(select):not(:where(");
    const before = theme.slice(0, at);
    expect(before.split("{").length - before.split("}").length).toBe(0);
  });

  it("行内链接的内缩焦点环无层、排在通用焦点环之后(工具类压不过无层的 outline-offset)", () => {
    const at = theme.indexOf(".easy-inline-link:focus-visible {");
    expect(at).toBeGreaterThan(theme.indexOf(":where(input, select, textarea, button, a, [tabindex]):not(:where("));
    const before = theme.slice(0, at);
    expect(before.split("{").length - before.split("}").length, "必须在顶层(无层)").toBe(0);
    expect(theme.slice(at, theme.indexOf("}", at))).toContain("outline-offset: -2px;");
  });

  it(".paper-card 在 components 层,工具类可直接覆盖", () => {
    const at = theme.indexOf(".paper-card {");
    const layerStart = theme.lastIndexOf("@layer components", at);
    expect(layerStart).toBeGreaterThan(-1);
  });
});

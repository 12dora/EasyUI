// @vitest-environment happy-dom
/**
 * 用户风险:页头关键事实行用了非 inline 排版(名列 8rem、分两列)或名 / 值字号不一致,宿主页头名值相隔很远、值显得过大。
 * 与 invariants 同一套假布局:`data-rect` / `data-style` 喂几何,在 happy-dom 里直接执行 `page.evaluate` 函数。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { auditPageHeaderFactsInPage, installControlKit, installKit, type AlignKitWindow } from "./index.mjs";

const STYLE_DEFAULTS = { visibility: "visible", display: "block", position: "static", flexDirection: "row", rowGap: "normal", columnGap: "normal", lineHeight: "20px", borderTopLeftRadius: "2px", fontSize: "13px", borderLeftWidth: "0px" };

function rectOf(el: Element) {
  const [left = 0, top = 0, width = 0, height = 0] = (el.getAttribute("data-rect") ?? "").split(",").map(Number);
  return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) };
}

function styleOf(el: Element): Record<string, unknown> {
  const own = el.getAttribute("data-style");
  const style: Record<string, string> = { ...STYLE_DEFAULTS, ...(own ? (JSON.parse(own) as Record<string, string>) : {}) };
  // 自定义属性(`--ui-gap-lg` 等)经 getPropertyValue 读,没给时同浏览器返回空串。
  return { ...style, getPropertyValue: (name: string) => style[name] ?? "" };
}

/** 用元素上的 data-rect / data-style 代替真实布局。 */
function installFakeLayout() {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return rectOf(this);
  });
  vi.spyOn(window, "getComputedStyle").mockImplementation((el) => styleOf(el) as unknown as CSSStyleDeclaration);
}

function mount(html: string) {
  document.body.innerHTML = html;
  installKit(1);
  installControlKit();
}

beforeEach(installFakeLayout);

afterEach(() => {
  document.body.innerHTML = "";
  delete (window as AlignKitWindow).__easyAlignKit;
  vi.restoreAllMocks();
});

const rules = (violations: Array<{ rule: string }>) => violations.map((v) => v.rule);

describe("page header facts", () => {
  const size = (px: number) => `data-style='{"fontSize":"${px}px"}'`;
  /** 一项:div 包 dt + dd,给定名 / 值字号;`attrs` 落在 div 上(data-emphasize 等)。 */
  const item = (top: number, label: number, value: number, attrs = "", rect = "20") =>
    `<div ${attrs} data-rect="0,${top},200,${rect}"><dt ${size(label)} data-rect="0,${top},60,${rect}"></dt><dd ${size(value)} data-rect="64,${top},120,${rect}"></dd></div>`;
  const facts = (layout: string, items: string, listAttrs = "") =>
    `<header data-part="page-header" data-rect="0,0,400,100"><div data-part="page-header-fact-list" ${listAttrs} data-rect="0,40,400,60">` +
    `<dl data-layout="${layout}" data-rect="0,40,400,40">${items}</dl></div></header>`;

  it("passes an inline list whose labels and values share one size", () => {
    mount(facts("inline", item(40, 13, 13) + item(60, 13, 13)));
    expect(auditPageHeaderFactsInPage()).toEqual([]);
  });

  it("flags a non-inline list, pointing at the dl", () => {
    mount(facts("horizontal", item(40, 13, 13)));
    const violations = auditPageHeaderFactsInPage();
    expect(rules(violations)).toEqual(["page-header-facts"]);
    expect(violations[0]?.selector).toContain("dl");
    expect(violations[0]?.detail).toBe("layout horizontal vs inline");
  });

  it("flags a label/value size mismatch once per list, with both sizes (the 12px label next to 14px value)", () => {
    mount(facts("inline", item(40, 12, 14) + item(60, 12, 14)));
    const violations = auditPageHeaderFactsInPage();
    expect(rules(violations)).toEqual(["page-header-facts"]);
    expect(violations[0]?.delta).toBe(2);
    expect(violations[0]?.detail).toBe("dt 12.0px vs dd 14.0px");
    expect(violations[0]?.selector).toContain("dl");
  });

  it("reports layout and size separately when both are wrong", () => {
    mount(facts("pairs", item(40, 12, 14)));
    expect(rules(auditPageHeaderFactsInPage())).toEqual(["page-header-facts", "page-header-facts"]);
  });

  it("pairs flat dt / dd children by order", () => {
    mount(
      `<div data-part="page-header-fact-list" data-rect="0,0,400,40"><dl data-layout="inline" data-rect="0,0,400,40">` +
        `<dt ${size(13)} data-rect="0,0,60,20"></dt><dd ${size(13)} data-rect="64,0,120,20"></dd>` +
        `<dt ${size(12)} data-rect="0,20,60,20"></dt><dd ${size(14)} data-rect="64,20,120,20"></dd></dl></div>`,
    );
    expect(auditPageHeaderFactsInPage()[0]?.detail).toBe("dt 12.0px vs dd 14.0px");
  });

  it("skips emphasized items, items hidden on the phone, hosts' dl without data-layout and lists outside the facts row", () => {
    mount(facts("inline", item(40, 13, 20, "data-emphasize") + item(60, 12, 14, "", "0")));
    expect(auditPageHeaderFactsInPage()).toEqual([]);
    mount(`<div data-part="page-header-fact-list" data-rect="0,0,400,40"><dl data-rect="0,0,400,40"><dt ${size(12)} data-rect="0,0,60,20"></dt><dd ${size(14)} data-rect="64,0,120,20"></dd></dl></div>`);
    expect(auditPageHeaderFactsInPage()).toEqual([]);
    mount(`<div data-rect="0,0,400,40"><dl data-layout="horizontal" data-rect="0,0,400,40">${item(0, 12, 14)}</dl></div>`);
    expect(auditPageHeaderFactsInPage()).toEqual([]);
  });

  it("ignores a dl nested inside a fact item (an expanded detail list is not the facts row)", () => {
    const nested = `<dl data-layout="horizontal" data-rect="0,50,200,20">${item(50, 12, 14)}</dl>`;
    mount(facts("inline", `<div data-rect="0,40,200,40"><dt ${size(13)} data-rect="0,40,60,20"></dt><dd ${size(13)} data-rect="64,40,120,40">${nested}</dd></div>`));
    expect(auditPageHeaderFactsInPage()).toEqual([]);
  });

  it("honours data-align-ignore on the list or an ancestor", () => {
    mount(facts("horizontal", item(40, 12, 14), 'data-align-ignore="page-header-facts"'));
    expect(auditPageHeaderFactsInPage()).toEqual([]);
  });
});

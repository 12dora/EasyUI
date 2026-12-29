// @vitest-environment happy-dom
/**
 * 用户风险:半高档(2xs,16px)控件在宿主页面里被控件行巡检误报(与 md 同行比较)或漏报(高度不是 16px / 粗指针下没回落到 sm)。
 * 几何喂法同 `testing-playwright.invariants.behavior.test.ts`。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { auditControlRowsInPage, installControlKit, installKit, type AlignKitWindow } from "./index.mjs";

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

describe("half-height control rows", () => {
  /** 半高档:md 输入框旁的一个 2xs 原生框 + 一个 antd 半高数字框(同一控件行容器);`font` 是三个文字控件的字号。 */
  const halfRow = (half: number, font = 13) => {
    const style = `data-style='{"fontSize":"${font}px"}'`;
    return (
      `<div data-part="card-action" data-rect="0,0,300,32"><input data-size="md" data-rect="0,0,100,32" ${style}>` +
      `<input data-size="2xs" data-rect="110,8,80,${half}" ${style}><div class="ant-input-number easy-size-2xs" data-rect="200,8,80,${half}"><input data-rect="204,9,60,14" ${style}></div></div>`
    );
  };
  const pointer = (coarse: boolean) =>
    vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({ matches: coarse && query === "(pointer: coarse)", media: query }) as MediaQueryList);

  it("accepts 16px as the 2xs tier on a fine pointer and never compares 2xs controls with md siblings", () => {
    pointer(false);
    mount(halfRow(16));
    expect(auditControlRowsInPage()).toEqual([]);
    mount(halfRow(24));
    const violations = auditControlRowsInPage();
    expect(rules(violations)).toEqual(["control-size-tier", "control-size-tier"]);
    expect(violations.map((v) => v.detail)).toEqual(["data-size=2xs expects 16px, got 24.0px", "easy-size-2xs expects 16px, got 24.0px"]);
  });

  it("on a coarse pointer expects the 2xs tier to fall back to sm (24px) with 16px text, still outside the md row comparison", () => {
    pointer(true);
    mount(halfRow(24, 16));
    expect(auditControlRowsInPage()).toEqual([]);
    mount(halfRow(16, 16));
    expect(rules(auditControlRowsInPage())).toEqual(["control-size-tier", "control-size-tier"]);
  });

  it("on a coarse pointer reports 2xs text controls below 16px (the touch font rule is not relaxed for 2xs)", () => {
    pointer(true);
    const html = halfRow(24, 16).replace(`<input data-size="2xs" data-rect="110,8,80,24" data-style='{"fontSize":"16px"}'>`, `<input data-size="2xs" data-rect="110,8,80,24" data-style='{"fontSize":"14px"}'>`);
    mount(html.replace(`<input data-rect="204,9,60,14" data-style='{"fontSize":"16px"}'>`, `<input data-rect="204,9,60,14" data-style='{"fontSize":"13px"}'>`));
    const violations = auditControlRowsInPage();
    expect(rules(violations)).toEqual(["control-font-size", "control-font-size"]);
    expect(violations.map((v) => v.detail)).toEqual(["font-size 14.0 < 16 on coarse pointer", "font-size 13.0 < 16 on coarse pointer"]);
  });

  it("checks an antd addon group (`.ant-input-group-wrapper.easy-size-2xs`) as one 2xs control", () => {
    pointer(false);
    mount('<span class="ant-input-group-wrapper easy-size-2xs" data-rect="0,0,120,16"><span class="ant-input-wrapper"><input class="ant-input" data-rect="0,0,90,16"><span class="ant-input-group-addon">%</span></span></span>');
    expect(auditControlRowsInPage()).toEqual([]);
    mount('<span class="ant-input-group-wrapper easy-size-2xs" data-rect="0,0,120,24"><span class="ant-input-wrapper"><input class="ant-input" data-rect="0,0,90,24"><span class="ant-input-group-addon">%</span></span></span>');
    expect(rules(auditControlRowsInPage())).toEqual(["control-size-tier"]);
  });
});

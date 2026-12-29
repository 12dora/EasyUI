// @vitest-environment happy-dom
/**
 * 用户风险:SplitButton 两半相邻侧有意抹成 0 圆角,控件行巡检把它们当两个独立控件比 `control-radius`,
 * 每个拆分按钮都被误报「圆角 6.0 vs 0.0」(outline 变体);同时外侧圆角不对时仍要报。
 * 几何喂法同 `testing-playwright.half-height.behavior.test.ts`。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { auditControlRowsInPage, installControlKit, installKit, type AlignKitWindow } from "./index.mjs";

const STYLE_DEFAULTS = { visibility: "visible", display: "block", position: "static", flexDirection: "row", rowGap: "normal", columnGap: "normal", lineHeight: "20px", borderTopLeftRadius: "6px", borderTopRightRadius: "6px", fontSize: "14px", borderLeftWidth: "0px" };

function rectOf(el: Element) {
  const [left = 0, top = 0, width = 0, height = 0] = (el.getAttribute("data-rect") ?? "").split(",").map(Number);
  return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) };
}

function styleOf(el: Element): Record<string, unknown> {
  const own = el.getAttribute("data-style");
  const style: Record<string, string> = { ...STYLE_DEFAULTS, ...(own ? (JSON.parse(own) as Record<string, string>) : {}) };
  return { ...style, getPropertyValue: (name: string) => style[name] ?? "" };
}

beforeEach(() => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return rectOf(this);
  });
  vi.spyOn(window, "getComputedStyle").mockImplementation((el) => styleOf(el) as unknown as CSSStyleDeclaration);
});

afterEach(() => {
  document.body.innerHTML = "";
  delete (window as AlignKitWindow).__easyAlignKit;
  vi.restoreAllMocks();
});

/** `primary` / `toggle`:两半的 data-style(`rounded-r-none` 的主动作右侧为 0,`rounded-l-none` 的下拉半边左侧为 0)。 */
function mountSplit(primary: string, toggle: string) {
  document.body.innerHTML =
    `<div data-part="page-header-actions" data-rect="0,0,300,32"><div data-part="split-button" data-rect="0,0,140,32">` +
    `<button data-part="split-button-primary" data-rect="0,0,100,32" data-style='${primary}'>x</button>` +
    `<button data-part="split-button-toggle" data-rect="99,0,41,32" data-style='${toggle}'>v</button></div>` +
    `<button data-rect="150,0,80,32">y</button></div>`;
  installKit(1);
  installControlKit();
}

const ATTACHED_PRIMARY = '{"borderTopRightRadius":"0px"}';
const ATTACHED_TOGGLE = '{"borderTopLeftRadius":"0px"}';

describe("SplitButton in control rows", () => {
  it("does not report the intentionally squared joined corners as control-radius", () => {
    mountSplit(ATTACHED_PRIMARY, ATTACHED_TOGGLE);
    expect(auditControlRowsInPage()).toEqual([]);
  });

  it("still reports a split half whose outer corner has the wrong radius", () => {
    mountSplit('{"borderTopLeftRadius":"12px","borderTopRightRadius":"0px"}', ATTACHED_TOGGLE);
    expect(auditControlRowsInPage().map((v) => v.rule)).toEqual(["control-radius"]);
    mountSplit(ATTACHED_PRIMARY, '{"borderTopLeftRadius":"0px","borderTopRightRadius":"12px"}');
    expect(auditControlRowsInPage().map((v) => v.rule)).toEqual(["control-radius"]);
  });
});

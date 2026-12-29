// 表单巡检单测共用的假布局:happy-dom 不做布局,`data-rect` / `data-style` / `data-scroll` 喂几何(见各测试文件头注释)。
import { afterEach, beforeEach, vi } from "vitest";

import { installControlKit, installFormKit, installFormLayoutKit, installKit, installPageWidthChecks, installPageWidthKit, installPageWidthPages, type AlignKitWindow } from "./index.mjs";

const STYLE_DEFAULTS: Record<string, string> = {
  visibility: "visible",
  display: "block",
  position: "static",
  flexDirection: "row",
  rowGap: "normal",
  columnGap: "normal",
  lineHeight: "20px",
  borderTopLeftRadius: "2px",
  fontSize: "13px",
  borderLeftWidth: "0px",
  borderRightWidth: "0px",
  paddingLeft: "0px",
  paddingRight: "0px",
  overflowX: "visible",
};

function rectOf(el: Element) {
  const [left = 0, top = 0, width = 0, height = 0] = (el.getAttribute("data-rect") ?? "").split(",").map(Number);
  return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) };
}

function styleOf(el: Element) {
  const own = el.getAttribute("data-style");
  const style: Record<string, string> = { ...STYLE_DEFAULTS, ...(own ? (JSON.parse(own) as Record<string, string>) : {}) };
  return { ...style, getPropertyValue: (name: string) => style[name] ?? "" };
}

export function installFakeLayout() {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return rectOf(this);
  });
  vi.spyOn(window, "getComputedStyle").mockImplementation((el) => styleOf(el) as unknown as CSSStyleDeclaration);
}

export function mount(html: string) {
  document.documentElement.setAttribute("data-style", '{"fontSize":"16px"}');
  document.body.innerHTML = html;
  for (const el of Array.from(document.querySelectorAll("[data-scroll]"))) {
    const [scroll = 0, client = 0] = (el.getAttribute("data-scroll") ?? "").split(",").map(Number);
    Object.defineProperty(el, "scrollWidth", { value: scroll, configurable: true });
    Object.defineProperty(el, "clientWidth", { value: client, configurable: true });
  }
  installKit(1);
  installControlKit();
  installFormKit();
  installFormLayoutKit();
  installPageWidthKit(1);
  installPageWidthPages();
  installPageWidthChecks();
}

/** 在测试文件顶层调用一次:每个用例前装假布局,之后清理。 */
export function useFakeLayout() {
  beforeEach(installFakeLayout);
  afterEach(cleanup);
}

function cleanup() {
  document.body.innerHTML = "";
  document.documentElement.removeAttribute("data-style");
  delete (window as AlignKitWindow).__easyAlignKit;
  vi.restoreAllMocks();
}

export const rules = (violations: Array<{ rule: string }>) => violations.map((v) => v.rule);


/**
 * 模拟 `page.evaluate(fn, arg)`:Playwright 只把 `fn.toString()` 送进浏览器,模块作用域里的常量 / 辅助函数一概带不过去。
 * 这里同样只用函数源码在全局作用域重建再执行,页内函数一旦引用了模块作用域的东西,单测立刻 `ReferenceError`。
 */
export function runSerialized(fn: unknown, arg?: unknown): unknown {
  if (typeof fn !== "function") throw new Error("expected a function");
  return new Function("arg", `return (${fn.toString()})(arg);`)(arg);
}

/**
 * 用户风险:路由接管点击 / 记导航意图的判断一坏 —— 新标签页、下载、修饰键点击被当成当前页导航,
 * 选中标记按在没去的入口上,超时后当前页被整页跳走。
 */
import { describe, expect, it } from "vitest";

import { isPlainNavClick } from "./plain-nav-click";

const PLAIN = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false };

describe("isPlainNavClick", () => {
  it("无修饰键的左键、缺省或 _self 目标才算", () => {
    expect(isPlainNavClick(PLAIN)).toBe(true);
    expect(isPlainNavClick(PLAIN, undefined, undefined)).toBe(true);
    expect(isPlainNavClick(PLAIN, "_self")).toBe(true);
    expect(isPlainNavClick(PLAIN, "", false)).toBe(true);
  });

  it.each([
    ["⌘", { metaKey: true }],
    ["Ctrl", { ctrlKey: true }],
    ["Shift", { shiftKey: true }],
    ["Alt", { altKey: true }],
    ["中键", { button: 1 }],
    ["已被拦下", { defaultPrevented: true }],
  ])("%s 不算", (_name, patch) => {
    expect(isPlainNavClick({ ...PLAIN, ...patch })).toBe(false);
  });

  it.each(["_blank", "_top", "_parent", "named-frame"])("target=%s 不算", (target) => {
    expect(isPlainNavClick(PLAIN, target)).toBe(false);
  });

  it("download 链接不算(含空串属性)", () => {
    expect(isPlainNavClick(PLAIN, undefined, true)).toBe(false);
    expect(isPlainNavClick(PLAIN, undefined, "report.csv")).toBe(false);
    expect(isPlainNavClick(PLAIN, undefined, "")).toBe(false);
  });
});

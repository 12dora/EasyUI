/**
 * User risk: 键盘用户在菜单里方向键卡在两端,或按首字母跳不到想要的动作。
 */
import { describe, expect, it } from "vitest";

import { isMenuNavKey, isTypeaheadKey, navTargetIndex, typeaheadIndex } from "./action-menu-keys";

describe("navTargetIndex", () => {
  it("↑↓ 首尾循环,Home / End 到两端", () => {
    expect(navTargetIndex("ArrowDown", 2, 3)).toBe(0);
    expect(navTargetIndex("ArrowUp", 0, 3)).toBe(2);
    expect(navTargetIndex("ArrowDown", 0, 3)).toBe(1);
    expect(navTargetIndex("Home", 2, 3)).toBe(0);
    expect(navTargetIndex("End", 0, 3)).toBe(2);
  });

  it("没有当前项时 ↓ 到第一项、↑ 到最后一项;空菜单返回 -1", () => {
    expect(navTargetIndex("ArrowDown", -1, 4)).toBe(0);
    expect(navTargetIndex("ArrowUp", -1, 4)).toBe(3);
    expect(navTargetIndex("ArrowDown", -1, 0)).toBe(-1);
  });

  it("只认导航键", () => {
    expect(isMenuNavKey("Home")).toBe(true);
    expect(isMenuNavKey("Enter")).toBe(false);
  });
});

describe("typeaheadIndex", () => {
  const texts = ["编辑", "Delete", "Duplicate", "Archive"];

  it("从当前项之后找首字母,大小写不敏感、循环", () => {
    expect(typeaheadIndex(texts, 0, "d")).toBe(1);
    expect(typeaheadIndex(texts, 1, "d")).toBe(2);
    expect(typeaheadIndex(texts, 2, "d")).toBe(1);
    expect(typeaheadIndex(texts, -1, "a")).toBe(3);
  });

  it("累积前缀从当前项本身开始匹配", () => {
    expect(typeaheadIndex(texts, 1, "du")).toBe(2);
    expect(typeaheadIndex(texts, 1, "de")).toBe(1);
  });

  it("同一字符连按在同首字母项之间轮转", () => {
    expect(typeaheadIndex(texts, 1, "dd")).toBe(2);
  });

  it("中文首字与找不到", () => {
    expect(typeaheadIndex(texts, 3, "编")).toBe(0);
    expect(typeaheadIndex(texts, 0, "z")).toBe(-1);
    expect(typeaheadIndex([], 0, "a")).toBe(-1);
  });

  it("只有不带修饰键的可打印单字符触发 typeahead", () => {
    const base = { ctrlKey: false, metaKey: false, altKey: false };
    expect(isTypeaheadKey({ ...base, key: "a" })).toBe(true);
    expect(isTypeaheadKey({ ...base, key: " " })).toBe(false);
    expect(isTypeaheadKey({ ...base, key: "Enter" })).toBe(false);
    expect(isTypeaheadKey({ ...base, key: "a", metaKey: true })).toBe(false);
  });
});

// @vitest-environment happy-dom
/**
 * 用户风险:客户 / 项目头像随主色或随机变色,同一家公司在不同页面颜色不同,列表里无法凭颜色认出;
 * 图片坏链留下破图。取色按名称稳定哈希到固定的头像色板(静态 --avatar-N 令牌,与图表色系无关),坏图退回文字。
 */
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { EntityAvatar, entityInitials, entityPaletteIndex } from "./entity-avatar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("entityInitials", () => {
  it.each([
    ["示例科技有限公司", "示"],
    ["  华东项目", "华"],
    ["ACME 华南", "华"],
    ["Example Corp", "EC"],
    ["example-tech-co", "ET"],
    ["acme", "A"],
    ["   ", "?"],
  ])("%s → %s", (name, expected) => {
    expect(entityInitials(name)).toBe(expected);
  });
});

describe("EntityAvatar", () => {
  it("同名同色、与主色无关", async () => {
    expect(entityPaletteIndex("示例科技")).toBe(entityPaletteIndex(" 示例科技 "));
    view = await mount(<EntityAvatar name="示例科技" testId="a" />);
    const el = byTestId(view.host, "a");
    expect(el.getAttribute("data-tone")).toMatch(/^avatar-[1-8]$/);
    expect(el.className).toMatch(/bg-avatar-[1-8]-soft text-avatar-[1-8]/);
    expect(el.className).not.toMatch(/action|amber|chart/);
    expect(el.className).toContain("rounded-md");
    expect(el.getAttribute("aria-label")).toBe("示例科技");
    expect(el.textContent).toBe("示");
  });

  it("不同名字铺开在多个色上", () => {
    const names = ["示例科技", "华东项目", "Example Corp", "产品甲", "产品乙", "北方仓", "南方仓", "Acme", "Globex", "Initech"];
    expect(new Set(names.map(entityPaletteIndex)).size).toBeGreaterThanOrEqual(3);
  });

  it("色板 8 色,全部落在 --avatar-N 令牌上,不引用图表令牌", () => {
    const names = Array.from({ length: 200 }, (_, i) => `实体${i}`);
    const indexes = new Set(names.map(entityPaletteIndex));
    expect(indexes.size).toBe(8);
    expect([...indexes].every((i) => i >= 0 && i < 8)).toBe(true);
  });

  it("字号取字号档,不写任意像素", async () => {
    const classes: string[] = [];
    for (const size of ["xs", "sm", "md", "lg"] as const) {
      view = await mount(<EntityAvatar name="示例科技" size={size} testId="a" />);
      classes.push(byTestId(view.host, "a").className);
      await view.unmount();
      view = null;
    }
    expect(classes.join(" ")).not.toMatch(/text-\[/);
    expect(classes[0]).toContain("text-body");
    expect(classes[3]).toContain("text-page-title");
  });

  it("circle 与尺寸族对齐 UserAvatar", async () => {
    view = await mount(<EntityAvatar name="Acme" shape="circle" size="lg" testId="a" />);
    const cls = byTestId(view.host, "a").className;
    expect(cls).toContain("rounded-full");
    expect(cls).toContain("h-14");
  });

  it("图片加载失败退回文字", async () => {
    view = await mount(<EntityAvatar name="示例科技" src="https://example.com/broken.png" testId="a" />);
    const img = byTestId(view.host, "a");
    expect(img.tagName).toBe("IMG");
    await act(async () => {
      img.dispatchEvent(new Event("error"));
    });
    const fallback = byTestId(view.host, "a");
    expect(fallback.tagName).toBe("SPAN");
    expect(fallback.textContent).toBe("示");
  });

  it("图片地址不安全时直接显示文字,不渲染 img", async () => {
    for (const url of ["javascript:alert(1)", "http://example.com/a.png", "//evil.example/a.png", "data:text/html;base64,PGI+"]) {
      view = await mount(<EntityAvatar name="示例科技" src={url} testId="a" />);
      expect(byTestId(view.host, "a").tagName).toBe("SPAN");
      await view.unmount();
      view = null;
    }
  });
});

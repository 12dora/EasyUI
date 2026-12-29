// @vitest-environment happy-dom
/**
 * 用户风险:三字中文名取前两字(王小明 → 「王小」)读起来像被截断的半个名字;
 * 按码点以外的方式切分还可能切开一个字。头像只显示名(小明),两字名整名显示,永远不带省略号。
 */
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { avatarInitials, safeAvatarUrl, UserAvatar } from "./avatar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("avatarInitials", () => {
  it.each([
    ["王小明", "小明"],
    ["孙佳怡", "佳怡"],
    ["上官明明", "明明"],
    ["李芳", "李芳"],
    ["明", "明"],
    [" 王 小明 ", "小明"],
    ["𠮷示例", "示例"],
  ])("中文名 %s → %s", (name, expected) => {
    expect(avatarInitials(name)).toBe(expected);
  });

  it("西文名取首尾两段首字母", () => {
    expect(avatarInitials("Ada Lovelace")).toBe("AL");
    expect(avatarInitials("alice b carol")).toBe("AC");
    expect(avatarInitials("alice")).toBe("AL");
  });

  it("姓名后的括号备注不参与取字", () => {
    expect(avatarInitials("王小明（北区）")).toBe("小明");
    expect(avatarInitials("Ada Lovelace (North)")).toBe("AL");
    expect(avatarInitials("（临时）")).not.toBe("");
  });

  it("从不输出省略号,空名回落到占位", () => {
    for (const name of ["王小明", "上官明明", "Ada Lovelace", ""]) expect(avatarInitials(name)).not.toContain("…");
    expect(avatarInitials("   ")).toBe("ET");
  });
});

describe("UserAvatar", () => {
  it("无头像图时圆圈里是名而不是姓 + 名的前两字", async () => {
    view = await mount(<UserAvatar name="王小明" size="xs" testId="avatar" />);
    const circle = byTestId(view.host, "avatar");
    expect(circle.textContent).toBe("小明");
    expect(circle.className).toContain("whitespace-nowrap");
    expect(circle.className).not.toContain("truncate");
  });

  it("2xs(24px) 头像只显示单字:中文取末字,西文取首字母,单字名原样显示", async () => {
    const cases: ReadonlyArray<[string, string]> = [
      ["王小明", "明"],
      ["李芳", "芳"],
      ["明", "明"],
      ["Ada Lovelace", "A"],
      ["alice", "A"],
      ["x", "X"],
      ["   ", "E"],
    ];
    for (const [name, expected] of cases) {
      view = await mount(<UserAvatar name={name} size="2xs" testId="avatar" />);
      const circle = byTestId(view.host, "avatar");
      expect(circle.textContent).toBe(expected);
      expect(circle.className).toContain("h-6");
      expect(circle.className).toContain("w-6");
      expect(circle.className).toContain("text-caption");
      await view.unmount();
      view = null;
    }
  });

  it("initials 圆圈是 role=img,名称是全名(与 EntityAvatar 一致),字母本身对读屏隐藏", async () => {
    view = await mount(<UserAvatar name="王小明" testId="avatar" />);
    const circle = byTestId(view.host, "avatar");
    expect(circle.getAttribute("role")).toBe("img");
    expect(circle.getAttribute("aria-label")).toBe("王小明");
    expect(circle.firstElementChild?.getAttribute("aria-hidden")).toBe("true");
  });

  it("有头像图时渲染图片,替代文字是全名", async () => {
    view = await mount(<UserAvatar name="王小明" avatarUrl="https://example.com/a.png" testId="avatar" />);
    expect(byTestId(view.host, "avatar").getAttribute("alt")).toBe("王小明");
  });

  it("头像地址不安全时直接显示文字头像,不渲染 img", async () => {
    for (const url of ["javascript:alert(1)", "http://example.com/a.png", "//evil.example/a.png", "data:text/html;base64,PGI+", "relative/a.png"]) {
      view = await mount(<UserAvatar name="王小明" avatarUrl={url} testId="avatar" />);
      const node = byTestId(view.host, "avatar");
      expect(node.tagName).not.toBe("IMG");
      expect(node.textContent).toBe("小明");
      await view.unmount();
      view = null;
    }
  });

  it("https、同源路径与小型内联图照常渲染 img", async () => {
    const inline = "data:image/png;base64,iVBORw0KGgo=";
    for (const url of ["https://example.com/a.png", "/media/a.png", inline]) {
      view = await mount(<UserAvatar name="王小明" avatarUrl={url} testId="avatar" />);
      expect(byTestId(view.host, "avatar").getAttribute("src")).toBe(url);
      await view.unmount();
      view = null;
    }
  });

  it("图片加载失败(404)后回落到文字头像并保持,不再回到 img", async () => {
    view = await mount(<UserAvatar name="王小明" avatarUrl="https://example.com/missing.png" testId="avatar" />);
    await act(async () => {
      byTestId(view!.host, "avatar").dispatchEvent(new Event("error"));
    });
    const node = byTestId(view.host, "avatar");
    expect(node.tagName).not.toBe("IMG");
    expect(node.textContent).toBe("小明");
    await view.rerender(<UserAvatar name="王小明" avatarUrl="https://example.com/missing.png" testId="avatar" />);
    expect(byTestId(view.host, "avatar").tagName).not.toBe("IMG");
    await view.rerender(<UserAvatar name="王小明" avatarUrl="https://example.com/other.png" testId="avatar" />);
    expect(byTestId(view.host, "avatar").tagName).toBe("IMG");
  });
});

describe("safeAvatarUrl", () => {
  it.each([
    [null, ""],
    [undefined, ""],
    ["", ""],
    ["   ", ""],
    ["javascript:alert(1)", ""],
    ["JavaScript:alert(1)", ""],
    ["http://example.com/a.png", ""],
    ["//evil.example/a.png", ""],
    ["/\\evil.example/a.png", ""],
    ["/\t/evil.example/a.png", ""],
    ["https:", ""],
    ["ftp://example.com/a.png", ""],
    ["data:text/html;base64,PGI+", ""],
    ["data:image/gif;base64,R0lGOD==", ""],
    ["data:image/png;base64,not base64!", ""],
    ["data:image/PNG;base64,iVBORw0KGgo=", ""],
    ["https://example.com/a.png", "https://example.com/a.png"],
    ["  https://example.com/a.png ", "https://example.com/a.png"],
    ["/media/a.png", "/media/a.png"],
    ["data:image/svg+xml;base64,PHN2Zy8+", "data:image/svg+xml;base64,PHN2Zy8+"],
    ["data:image/webp;base64,UklGRg==", "data:image/webp;base64,UklGRg=="],
    // 宿主自带的图片:对象 URL、打包资源(相对地址、内联 SVG 文本)。
    ["blob:https://example.com/0f8c", "blob:https://example.com/0f8c"],
    ["./assets/a.png", "./assets/a.png"],
    ["../assets/a.png", "../assets/a.png"],
    ["data:image/svg+xml,%3csvg/%3e", "data:image/svg+xml,%3csvg/%3e"],
    ["data:image/svg+xml;utf8,%3Csvg%2F%3E", "data:image/svg+xml;utf8,%3Csvg%2F%3E"],
    ["assets/a.png", ""],
  ])("%j → %j", (input, expected) => {
    expect(safeAvatarUrl(input)).toBe(expected);
  });

  it("http 绝对地址一律拒绝,与当前页面同源的也一样(服务端与客户端结论一致)", () => {
    expect(window.location.protocol).toBe("http:");
    expect(safeAvatarUrl(`${window.location.origin}/media/a.png`)).toBe("");
  });

  it("内联图体积上限 16384 字符:上限内通过,超出拒绝", () => {
    const prefix = "data:image/png;base64,";
    expect(safeAvatarUrl(prefix + "A".repeat(16384 - prefix.length))).not.toBe("");
    expect(safeAvatarUrl(prefix + "A".repeat(16384 - prefix.length + 1))).toBe("");
  });
});

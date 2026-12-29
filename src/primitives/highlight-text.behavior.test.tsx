// @vitest-environment happy-dom
/**
 * 用户风险:搜索结果不标命中词,用户不知道为什么这条被搜出来(尤其拼音 / 首字母命中);
 * 高亮用了写死的黄底,深色主题下刺眼或看不清。这里守住结构、主题类与 testId。
 */
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { HIGHLIGHT_HIT_CLASS, HighlightText } from "./highlight-text";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function marks(): string[] {
  return Array.from(view?.host.querySelectorAll("mark[data-part='hit']") ?? []).map((el) => el.textContent ?? "");
}

describe("HighlightText", () => {
  it("wraps each hit in a theme-token mark and keeps the full text", async () => {
    view = await mount(<HighlightText text="上海精工 · 精工科技" query="精工" testId="name" />);
    const root = view.host.querySelector("[data-test-id='name']");
    expect(root?.textContent).toBe("上海精工 · 精工科技");
    expect(marks()).toEqual(["精工", "精工"]);
    const mark = view.host.querySelector("mark");
    expect(mark?.getAttribute("data-test-id")).toBe("name-hit");
    expect(mark?.className).toBe(HIGHLIGHT_HIT_CLASS);
    expect(mark?.className).toContain("text-amber");
    expect(mark?.className).toContain("font-medium");
    expect(mark?.className).not.toContain("bg-amber-soft");
  });

  it("marks pinyin and initials hits through the subject's pinyin columns", async () => {
    const subject = { namePinyin: "wangxiaoming", namePinyinInitials: "wxm" };
    view = await mount(<HighlightText text="王小明" query="xiaoming" subject={subject} />);
    expect(marks()).toEqual(["小明"]);
    await view.unmount();
    view = await mount(<HighlightText text="王小明" query="wx" subject={subject} />);
    expect(marks()).toEqual(["王小"]);
  });

  it("accepts several keywords (searchWords)", async () => {
    view = await mount(<HighlightText text="销售部华东区" query={["销售", "华东"]} />);
    expect(marks()).toEqual(["销售", "华东"]);
  });

  it("renders plain text without marks for an empty query or a miss", async () => {
    view = await mount(<HighlightText text="王小明" query="" />);
    expect(view.host.querySelector("mark")).toBeNull();
    expect(view.host.textContent).toBe("王小明");
    await view.unmount();
    view = await mount(<HighlightText text="王小明" query="张" />);
    expect(view.host.querySelector("mark")).toBeNull();
  });

  it("full-width keyword marks the half-width text", async () => {
    view = await mount(<HighlightText text="EMP-0042" query="ｅｍｐ" />);
    expect(marks()).toEqual(["EMP"]);
  });
});

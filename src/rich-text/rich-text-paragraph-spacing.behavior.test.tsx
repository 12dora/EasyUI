// @vitest-environment happy-dom
/**
 * User risk: 用户把 Enter 当「下一行」,编辑器却按「下一段」排版 —— 连续段落之间在行高之外再叠 0.75em,
 * 只读展示同样被撑开。样式只收紧相邻段落:happy-dom 不算样式,这里钉住规则本身;
 * 同时钉住 Markdown 里的段落分隔(`\n\n`)不变,收紧的只是绘制。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import type { MountedView } from "../enterprise/behavior-test-utils";
import { contentOf, editorOf, mountRte } from "./rich-text-test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

const css = readFileSync(join(__dirname, "rich-text.css"), "utf8");

describe("RichMarkdownEditor — 相邻段落间距", () => {
  it("样式:相邻段落零间距,且排在通用 `> * + *` 之后(同权重,后者生效)", () => {
    const generic = css.indexOf(".easy-rte-content > * + * { margin-top: 0.75em; }");
    const paragraphs = css.indexOf(".easy-rte-content > p + p { margin-top: 0; }");
    expect(generic).toBeGreaterThan(-1);
    expect(paragraphs).toBeGreaterThan(generic);
  });

  it("两段文字仍是两个 <p>,Markdown 以空行分隔往返不变", async () => {
    const source = "第一行\n\n第二行\n\n第三行";
    view = await mountRte({ value: source });
    expect(Array.from(contentOf(view.host).children).filter((node) => node.tagName === "P")).toHaveLength(3);
    expect(editorOf(view.host).getMarkdown().trimEnd()).toBe(source);
  });
});

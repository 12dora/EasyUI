// @vitest-environment happy-dom
/**
 * User risk: 业务表单只想给常用排版;如果隐藏的按钮还在、空组留下孤立分隔线,
 * 或隐藏表格后光标落进已有表格仍弹出表格操作,作者就会碰到本不该出现的功能。
 */
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { settle, type MountedView } from "../enterprise/behavior-test-utils";
import { editorOf, mountRte } from "./rich-text-test-utils";
import { RICH_TEXT_BASIC_CONTROLS_HIDDEN, type RichMarkdownEditorProps } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function mountEditor(overrides: Partial<RichMarkdownEditorProps> = {}): Promise<MountedView> {
  view = await mountRte(overrides);
  return view;
}

function toolbarOf(host: ParentNode): HTMLElement {
  const el = host.querySelector("[role='toolbar']");
  if (!(el instanceof HTMLElement)) throw new Error("Missing toolbar");
  return el;
}

function buttonKeys(host: ParentNode): string[] {
  return Array.from(toolbarOf(host).querySelectorAll(":scope > button")).map((el) =>
    (el.getAttribute("data-test-id") ?? "").replace(/^rte-/, ""),
  );
}

function separatorCount(host: ParentNode): number {
  return toolbarOf(host).querySelectorAll(":scope > span[aria-hidden='true']").length;
}

const TABLE_MARKDOWN = "| a | b |\n| --- | --- |\n| 1 | 2 |";

async function caretIntoTable(host: ParentNode) {
  const editor = editorOf(host);
  await act(async () => {
    let inside = 0;
    editor.state.doc.descendants((node, pos) => {
      if (!inside && node.type.name === "tableCell") inside = pos + 2;
    });
    editor.commands.focus();
    editor.commands.setTextSelection(inside);
  });
  await settle();
}

describe("RichMarkdownEditor — hiddenControls", () => {
  it("默认显示全部 16 个按钮和 4 条分隔线", async () => {
    const { host } = await mountEditor();
    expect(buttonKeys(host)).toHaveLength(16);
    expect(separatorCount(host)).toBe(4);
  });

  it("隐藏的按钮不渲染,其余顺序不变", async () => {
    const { host } = await mountEditor({ hiddenControls: ["bold", "image"] });
    const keys = buttonKeys(host);
    expect(keys).not.toContain("bold");
    expect(keys).not.toContain("image");
    expect(keys.slice(0, 5)).toEqual(["undo", "redo", "heading2", "heading3", "italic"]);
    expect(separatorCount(host)).toBe(4);
  });

  it("整组隐藏时连同分隔线一起去掉", async () => {
    const { host } = await mountEditor({ hiddenControls: ["undo", "redo", "heading2", "heading3"] });
    expect(buttonKeys(host)[0]).toBe("bold");
    expect(separatorCount(host)).toBe(2);
    expect(toolbarOf(host).firstElementChild?.tagName).toBe("BUTTON");
  });

  it("RICH_TEXT_BASIC_CONTROLS_HIDDEN 去掉技术排版按钮", async () => {
    const { host } = await mountEditor({ hiddenControls: RICH_TEXT_BASIC_CONTROLS_HIDDEN });
    const keys = buttonKeys(host);
    for (const key of ["code", "codeBlock", "table", "horizontalRule"]) expect(keys).not.toContain(key);
    expect(keys).toHaveLength(12);
    expect(separatorCount(host)).toBe(4);
  });

  it("光标在表格里时默认出现表格操作", async () => {
    const { host } = await mountEditor({ value: TABLE_MARKDOWN });
    await caretIntoTable(host);
    expect(host.querySelector("[data-test-id='rte-table-tools']")).not.toBeNull();
  });

  it("隐藏 table 后光标在表格里也不出现表格操作", async () => {
    const { host } = await mountEditor({ value: TABLE_MARKDOWN, hiddenControls: ["table"] });
    await caretIntoTable(host);
    expect(host.querySelector("[data-test-id='rte-table-tools']")).toBeNull();
  });

  it("工具条仍带可访问名称", async () => {
    const { host } = await mountEditor({ hiddenControls: ["undo"] });
    expect(toolbarOf(host).getAttribute("aria-label")).toBe("Formatting");
  });
});

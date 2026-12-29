// @vitest-environment happy-dom
/**
 * User risk: lesson authors edit Markdown through a WYSIWYG surface. If the
 * editor drops formatting on load, emits on load (false "unsaved changes"),
 * writes a display blob URL instead of `attachment:<id>`, or stays editable
 * while disabled, the stored lesson body silently diverges from what the
 * author saw.
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { click, fill, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { button, contentOf, editorOf, LABELS, mountRte, pickFile, renderEditor } from "./rich-text-test-utils";
import type { RichMarkdownEditorProps } from "./types";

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

describe("RichMarkdownEditor — Markdown in/out", () => {
  it("renders initial Markdown as formatted content without emitting onChange", async () => {
    const onChange = vi.fn();
    const { host } = await mountEditor({ value: "## Title\n\nHello **bold** and *it*\n\n- one\n- two", onChange });
    const content = contentOf(host);

    expect(content.querySelector("h2")?.textContent).toBe("Title");
    expect(content.querySelector("strong")?.textContent).toBe("bold");
    expect(content.querySelector("em")?.textContent).toBe("it");
    expect(content.querySelectorAll("ul > li")).toHaveLength(2);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("round-trips the supported Markdown subset unchanged", async () => {
    const source = [
      "## Heading",
      "",
      "Text with **bold**, *italic*, ~~strike~~, `code` and [a link](https://example.com).",
      "",
      "![diagram](attachment:42)",
      "",
      "1. first",
      "2. second",
      "",
      "> quoted",
      "",
      "```js",
      "let x = 1;",
      "```",
      "",
      "---",
      "",
      "### Sub",
    ].join("\n");
    const { host } = await mountEditor({ value: source });
    expect(editorOf(host).getMarkdown().trimEnd()).toBe(source);
  });

  it("emits Markdown after a toolbar action", async () => {
    const onChange = vi.fn();
    const { host } = await mountEditor({ value: "Hello", onChange });
    await act(async () => {
      editorOf(host).commands.selectAll();
    });
    await click(button(host, "bold"));

    expect(onChange).toHaveBeenLastCalledWith("**Hello**");
    expect(button(host, "bold").getAttribute("aria-pressed")).toBe("true");
    expect(button(host, "bold").getAttribute("aria-label")).toBe("Bold");
  });

  it("replaces content when value changes externally, but not for its own echo", async () => {
    const onChange = vi.fn();
    view = await mountEditor({ value: "First", onChange });
    await view.rerender(renderEditor({ value: "## Second", onChange }));
    await settle();

    expect(contentOf(view.host).querySelector("h2")?.textContent).toBe("Second");
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("RichMarkdownEditor — images", () => {
  it("uploads a picked file and writes the returned source into Markdown", async () => {
    const onChange = vi.fn();
    const onUploadImage = vi.fn(async () => ({ src: "attachment:x" }));
    const { host } = await mountEditor({ value: "", onChange, onUploadImage });
    const file = new File(["png"], "shot.png", { type: "image/png" });
    await pickFile(host, file);

    expect(onUploadImage).toHaveBeenCalledWith(file);
    expect(onChange.mock.calls.at(-1)?.[0]).toContain("![](attachment:x)");
  });

  it("reports upload failures through onUploadError and inserts nothing", async () => {
    const onChange = vi.fn();
    const failure = new Error("too large");
    const onUploadError = vi.fn();
    const { host } = await mountEditor({
      onChange,
      onUploadError,
      onUploadImage: vi.fn(async () => {
        throw failure;
      }),
    });
    await pickFile(host, new File(["png"], "big.png", { type: "image/png" }));

    expect(onUploadError).toHaveBeenCalledWith(failure);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("disables the image button when the host provides no uploader", async () => {
    const { host } = await mountEditor();
    expect(button(host, "image").disabled).toBe(true);
  });

  it("displays stored sources through resolveImageSrc, with a placeholder while pending", async () => {
    let release: (url: string) => void = () => undefined;
    const resolveImageSrc = vi.fn(() => new Promise<string>((resolve) => (release = resolve)));
    const { host } = await mountEditor({ value: "![chart](attachment:abc)", resolveImageSrc });

    expect(resolveImageSrc).toHaveBeenCalledWith("attachment:abc", { signal: expect.any(AbortSignal) });
    expect(host.querySelector(".easy-rte-image img")).toBeNull();
    expect(host.querySelector(".easy-rte-image-placeholder")?.getAttribute("aria-label")).toBe("chart");

    await act(async () => release("blob:resolved-abc"));
    await settle();
    const img = host.querySelector(".easy-rte-image img");
    expect(img?.getAttribute("src")).toBe("blob:resolved-abc");
    expect(img?.getAttribute("alt")).toBe("chart");
    expect(editorOf(host).getMarkdown().trimEnd()).toBe("![chart](attachment:abc)");
  });
});

describe("RichMarkdownEditor — links", () => {
  it("refuses a javascript: link and applies an https one", async () => {
    const onChange = vi.fn();
    const { host } = await mountEditor({ value: "Docs", onChange });
    await act(async () => {
      editorOf(host).commands.selectAll();
    });
    await click(button(host, "link"));
    const input = host.querySelector("[data-test-id='rte-link-input']") as HTMLInputElement;
    const apply = host.querySelector("[data-test-id='rte-link-apply']") as HTMLButtonElement;

    await fill(input, "javascript:alert(1)");
    await click(apply);
    expect(host.querySelector("[role='alert']")?.textContent).toBe(LABELS.linkInvalid);
    expect(onChange).not.toHaveBeenCalled();

    await fill(input, "example.com/docs");
    await click(apply);
    expect(onChange).toHaveBeenLastCalledWith("[Docs](https://example.com/docs)");
    expect(host.querySelector("[data-test-id='rte-link-bar']")).toBeNull();
  });
});

describe("RichMarkdownEditor — tables", () => {
  const headerCells = (host: ParentNode) => host.querySelectorAll(".easy-rte-content table tr:first-child th").length;
  const columns = (host: ParentNode) => host.querySelectorAll(".easy-rte-content table tr:first-child > th, .easy-rte-content table tr:first-child > td").length;
  const rows = (host: ParentNode) => host.querySelectorAll(".easy-rte-content table tr").length;

  it("inserts a 3×3 table with a header row and shows table tools only inside it", async () => {
    const onChange = vi.fn();
    const { host } = await mountEditor({ value: "", onChange });
    expect(host.querySelector("[data-test-id='rte-table-tools']")).toBeNull();

    await click(button(host, "table"));
    expect(rows(host)).toBe(3);
    expect(headerCells(host)).toBe(3);
    expect(onChange.mock.calls.at(-1)?.[0]).toMatch(/^\| +\| +\| +\|\n\| --- \| --- \| --- \|/);
    expect(host.querySelector("[data-test-id='rte-table-tools']")?.getAttribute("aria-label")).toBe("Table tools");
    expect(button(host, "table").disabled).toBe(true);
  });

  it("adds and deletes rows and columns, then deletes the table", async () => {
    const { host } = await mountEditor({ value: "" });
    await click(button(host, "table"));

    await click(button(host, "tableAddRow"));
    expect(rows(host)).toBe(4);
    await click(button(host, "tableAddColumn"));
    expect(columns(host)).toBe(4);
    await click(button(host, "tableDeleteRow"));
    expect(rows(host)).toBe(3);
    await click(button(host, "tableDeleteColumn"));
    expect(columns(host)).toBe(3);
    expect(button(host, "tableDelete").textContent).toBe("Delete table");

    await click(button(host, "tableDelete"));
    expect(host.querySelector(".easy-rte-content table")).toBeNull();
    expect(host.querySelector("[data-test-id='rte-table-tools']")).toBeNull();
  });
});

describe("RichMarkdownEditor — disabled", () => {
  it("is read-only with every toolbar button disabled", async () => {
    const { host } = await mountEditor({ value: "Locked", disabled: true, onUploadImage: vi.fn() });
    const content = contentOf(host);

    expect(content.getAttribute("contenteditable")).toBe("false");
    expect(content.getAttribute("aria-disabled")).toBe("true");
    const buttons = host.querySelectorAll("[role='toolbar'] button");
    expect(buttons.length).toBeGreaterThan(10);
    for (const b of buttons) expect((b as HTMLButtonElement).disabled).toBe(true);
  });

  it("lets a host Field label name the editable area", async () => {
    const { host } = await mountEditor({ "aria-labelledby": "body-label", "aria-label": "Lesson body" });
    const content = contentOf(host);

    expect(content.getAttribute("aria-labelledby")).toBe("body-label");
    expect(content.getAttribute("aria-label")).toBe("Lesson body");
    expect(content.getAttribute("aria-multiline")).toBe("true");
  });

  it("passes id and aria attributes to the editable element", async () => {
    const { host } = await mountEditor({ id: "lesson-body", "aria-describedby": "hint", "aria-invalid": true, testId: "body-editor" });
    const content = contentOf(host);

    expect(content.id).toBe("lesson-body");
    expect(content.getAttribute("aria-describedby")).toBe("hint");
    expect(content.getAttribute("aria-invalid")).toBe("true");
    expect(content.getAttribute("role")).toBe("textbox");
    expect(host.querySelector("[data-test-id='body-editor']")?.getAttribute("data-invalid")).toBe("true");
  });
});

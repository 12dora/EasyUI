// @vitest-environment happy-dom
/**
 * User risk: what the editor saves must never be worse than what it loaded.
 * Unsafe URLs must not survive a load/save cycle, a slow upload must not land
 * in a document that was replaced or locked meanwhile, code samples and image
 * attributes must not break their Markdown syntax, and keyboard users must not
 * lose focus when they dismiss the link row.
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { click, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { button, contentOf, editorOf, mountRte, pickFile, renderEditor } from "./rich-text-test-utils";
import type { RichMarkdownEditorProps, RichMarkdownImageUpload } from "./types";
import { UnsupportedImageSourceError } from "./use-image-upload";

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

function deferredUpload() {
  let resolve: (value: RichMarkdownImageUpload) => void = () => undefined;
  const promise = new Promise<RichMarkdownImageUpload>((done) => (resolve = done));
  return { onUploadImage: vi.fn(() => promise), resolve };
}

const png = () => new File(["png"], "shot.png", { type: "image/png" });
const markdownOf = (host: ParentNode) => editorOf(host).getMarkdown().trim();

describe("URL policy on load", () => {
  it("drops unsafe links and images but keeps their text", async () => {
    const value = [
      "[bad](javascript:alert(1)) [ok](https://example.com) [rel](/docs)",
      "",
      "![inline-data](data:image/png;base64,AAAA)",
      "",
      "![att](attachment:7)",
    ].join("\n");
    const { host } = await mountEditor({ value });
    const markdown = markdownOf(host);

    expect(markdown).not.toContain("javascript:");
    expect(markdown).not.toContain("data:");
    expect(markdown).toContain("bad [ok](https://example.com) [rel](/docs)");
    expect(markdown).toContain("inline-data");
    expect(markdown).toContain("![att](attachment:7)");
  });

  it("drops every reference-, percent- or control-obfuscated scheme", async () => {
    const bypasses = [
      "javascript&#58;alert%281%29",
      "&#x6A;avascript:alert(1)",
      "&#106avascript:alert(1)",
      "javascript&#58alert(1)",
      "javascript&amp;#58;alert(1)",
      "https%3A/../api/x",
      "https&#58;//example.com",
    ];
    const value = bypasses.map((href, index) => `[l${index}](${href})`).join(" ");
    const { host } = await mountEditor({ value });

    expect(contentOf(host).querySelector("a")).toBeNull();
    expect(markdownOf(host)).toBe(bypasses.map((_href, index) => `l${index}`).join(" "));
  });

  it("keeps safe links with & intact across three save cycles", async () => {
    const original = "[mail](mailto:a&copy;b@x.com) [rel](/a?x=1&y=2) [web](https://example.com/?a=1&amp;b=2)";
    const expected = "[mail](mailto:a\\&copy;b@x.com) [rel](/a?x=1\\&y=2) [web](https://example.com/?a=1\\&amp;b=2)";
    let markdown = original;
    for (let cycle = 0; cycle < 3; cycle += 1) {
      const mounted = await mountRte({ value: markdown });
      const hrefs = Array.from(mounted.host.querySelectorAll(".easy-rte-content a"), (a) => a.getAttribute("href"));
      markdown = markdownOf(mounted.host);
      await mounted.unmount();
      expect(hrefs).toEqual(["mailto:a&copy;b@x.com", "/a?x=1&y=2", "https://example.com/?a=1&amp;b=2"]);
      expect(markdown).toBe(expected);
    }
  });

  it("keeps an image alt containing a code span with ] intact", async () => {
    const { host } = await mountEditor({ value: "![al`]`t](attachment:1)" });
    // Unresolved stored source: the placeholder carries the alt (no attachment: src reaches an <img>).
    expect(host.querySelector(".easy-rte-image-placeholder")?.getAttribute("aria-label")).toBe("al`]`t");
    expect(markdownOf(host)).toBe("![al`\\]`t](attachment:1)");
  });

  it("keeps image alt text with \\ [ ] unchanged across three load/save cycles", async () => {
    let markdown = "![a\\\\b \\[c\\] \\\\\\]](attachment:1)";
    for (let cycle = 0; cycle < 3; cycle += 1) {
      const mounted = await mountRte({ value: markdown });
      const alt = mounted.host.querySelector(".easy-rte-image-placeholder")?.getAttribute("aria-label");
      const next = markdownOf(mounted.host);
      await mounted.unmount();
      expect(alt).toBe("a\\b [c] \\]");
      expect(next).toBe(markdown);
      markdown = next;
    }
  });

  it("refuses an upload result outside the image policy", async () => {
    const onChange = vi.fn();
    const onUploadError = vi.fn();
    const { host } = await mountEditor({
      onChange,
      onUploadError,
      onUploadImage: vi.fn(async () => ({ src: "javascript:alert(1)" })),
    });
    await pickFile(host, png());

    expect(onUploadError).toHaveBeenCalledWith(expect.any(UnsupportedImageSourceError));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("in-flight uploads", () => {
  it("discards an upload when the value replaced the document meanwhile", async () => {
    const onChange = vi.fn();
    const upload = deferredUpload();
    view = await mountEditor({ value: "Old", onChange, onUploadImage: upload.onUploadImage });
    await pickFile(view.host, png());
    await view.rerender(renderEditor({ value: "Replaced", onChange, onUploadImage: upload.onUploadImage }));
    await settle();

    await act(async () => upload.resolve({ src: "attachment:late" }));
    await settle();
    expect(markdownOf(view.host)).toBe("Replaced");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("discards an upload when the editor became disabled meanwhile", async () => {
    const onChange = vi.fn();
    const upload = deferredUpload();
    view = await mountEditor({ value: "Text", onChange, onUploadImage: upload.onUploadImage });
    await pickFile(view.host, png());
    await view.rerender(renderEditor({ value: "Text", onChange, onUploadImage: upload.onUploadImage, disabled: true }));

    await act(async () => upload.resolve({ src: "attachment:late" }));
    await settle();
    expect(markdownOf(view.host)).toBe("Text");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("inserts at the upload-start position mapped through later edits, without taking focus", async () => {
    const onChange = vi.fn();
    const upload = deferredUpload();
    const { host } = await mountEditor({ value: "Hello", onChange, onUploadImage: upload.onUploadImage });
    const editor = editorOf(host);
    await act(async () => {
      editor.commands.setTextSelection(1);
    });
    await pickFile(host, png());
    await act(async () => {
      editor.commands.insertContentAt(1, "XX");
    });

    await act(async () => upload.resolve({ src: "attachment:x" }));
    await settle();
    const markdown = String(onChange.mock.calls.at(-1)?.[0]);
    expect(markdown.indexOf("XX")).toBeLessThan(markdown.indexOf("![](attachment:x)"));
    expect(markdown.indexOf("![](attachment:x)")).toBeLessThan(markdown.indexOf("Hello"));
    expect(document.activeElement).not.toBe(contentOf(host));
  });

  it("escapes alt text and source of an uploaded image", async () => {
    const onChange = vi.fn();
    const { host } = await mountEditor({
      onChange,
      onUploadImage: vi.fn(async () => ({ src: "attachment:a b(1)", alt: "x]y" })),
    });
    await pickFile(host, png());

    expect(onChange.mock.calls.at(-1)?.[0]).toContain("![x\\]y](<attachment:a b(1)>)");
  });

  it("hands an opaque source back to the resolver verbatim after a reload", async () => {
    const resolveImageSrc = vi.fn(async (src: string) => `blob:${src}`);
    const { host } = await mountEditor({ value: "![x](<attachment:a b(1)>)", resolveImageSrc });

    expect(resolveImageSrc).toHaveBeenCalledWith("attachment:a b(1)", { signal: expect.any(AbortSignal) });
    expect(markdownOf(host)).toBe("![x](<attachment:a b(1)>)");
  });

  it("keeps the user's selection where it is when an upload lands", async () => {
    const upload = deferredUpload();
    const { host } = await mountEditor({ value: "Hello", onUploadImage: upload.onUploadImage });
    const editor = editorOf(host);
    await act(async () => {
      editor.commands.setTextSelection(3);
    });
    await pickFile(host, png());
    await act(async () => {
      editor.commands.setTextSelection(6);
    });

    await act(async () => upload.resolve({ src: "attachment:x" }));
    await settle();
    const { $from } = editor.state.selection;
    expect(markdownOf(host)).toBe("He\n\n![](attachment:x)\n\nllo");
    expect($from.parent.textContent).toBe("llo");
    expect($from.parentOffset).toBe(3);
  });

  it("discards an upload when the editor was disabled and re-enabled meanwhile", async () => {
    const onChange = vi.fn();
    const upload = deferredUpload();
    const props = { value: "Text", onChange, onUploadImage: upload.onUploadImage };
    view = await mountEditor(props);
    await pickFile(view.host, png());
    await view.rerender(renderEditor({ ...props, disabled: true }));
    await view.rerender(renderEditor({ ...props, disabled: false }));

    await act(async () => upload.resolve({ src: "attachment:late" }));
    await settle();
    expect(markdownOf(view.host)).toBe("Text");
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("serialization and focus", () => {
  it("keeps a code block containing ``` intact with a longer fence", async () => {
    const value = "````\na ``` b\n````";
    const { host } = await mountEditor({ value });

    expect(contentOf(host).querySelector("pre")?.textContent).toBe("a ``` b");
    expect(markdownOf(host)).toBe(value);
  });

  it("returns focus to the editor when the link row is cancelled", async () => {
    const { host } = await mountEditor({ value: "Docs" });
    await click(button(host, "link"));
    expect(document.activeElement?.getAttribute("data-test-id")).toBe("rte-link-input");

    await click(button(host, "link-cancel"));
    await settle(30);
    expect(host.querySelector("[data-test-id='rte-link-bar']")).toBeNull();
    expect(document.activeElement).toBe(contentOf(host));
  });

  it("marks the editable area required", async () => {
    const { host } = await mountEditor({ "aria-required": true });
    expect(contentOf(host).getAttribute("aria-required")).toBe("true");
  });
});

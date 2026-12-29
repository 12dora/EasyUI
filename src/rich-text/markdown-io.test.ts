/**
 * User risk: the editor writes lesson bodies as Markdown. A link that slips
 * through as `javascript:` is stored XSS bait for every reader; an inline image
 * that the parser leaves inside a paragraph makes ProseMirror reject the whole
 * document and the author loses the text around it.
 */
import { describe, expect, it } from "vitest";
import type { JSONContent } from "@tiptap/react";
import { imageFilesFrom, isSafeLinkHref, normalizeImageBlocks, normalizeLinkHref } from "./markdown-io";

describe("link href guard", () => {
  it("accepts http, https and mailto", () => {
    expect(isSafeLinkHref("https://example.com/a?b=1")).toBe(true);
    expect(isSafeLinkHref("http://example.com")).toBe(true);
    expect(isSafeLinkHref("mailto:alice@example.com")).toBe(true);
  });

  it("rejects script, data, relative and protocol-less input", () => {
    expect(isSafeLinkHref("javascript:alert(1)")).toBe(false);
    expect(isSafeLinkHref("data:text/html,x")).toBe(false);
    expect(isSafeLinkHref("/api/v1/attachments/1")).toBe(false);
    expect(isSafeLinkHref("ftp://example.com")).toBe(false);
  });

  it("normalizes user input: trims, prefixes https on a bare host, refuses the rest", () => {
    expect(normalizeLinkHref("  https://example.com  ")).toBe("https://example.com");
    expect(normalizeLinkHref("example.com/docs")).toBe("https://example.com/docs");
    expect(normalizeLinkHref("JavaScript:alert(1)")).toBeNull();
    expect(normalizeLinkHref("not a url")).toBeNull();
    expect(normalizeLinkHref("")).toBeNull();
    expect(normalizeLinkHref("/relative/path")).toBeNull();
  });
});

const image = (src: string): JSONContent => ({ type: "image", attrs: { src, alt: "" } });
const text = (value: string): JSONContent => ({ type: "text", text: value });

describe("normalizeImageBlocks", () => {
  it("moves an inline image out of its paragraph, keeping text on both sides", () => {
    const doc: JSONContent = {
      type: "doc",
      content: [{ type: "paragraph", content: [text("before "), image("attachment:a"), text(" after")] }],
    };
    expect(normalizeImageBlocks(doc).content).toEqual([
      { type: "paragraph", content: [text("before ")] },
      image("attachment:a"),
      { type: "paragraph", content: [text(" after")] },
    ]);
  });

  it("keeps a list item valid when its paragraph held only an image", () => {
    const doc: JSONContent = {
      type: "doc",
      content: [
        {
          type: "bulletList",
          content: [{ type: "listItem", content: [{ type: "paragraph", content: [image("attachment:z")] }] }],
        },
      ],
    };
    const item = normalizeImageBlocks(doc).content?.[0]?.content?.[0];
    expect(item?.content).toEqual([{ type: "paragraph" }, image("attachment:z")]);
  });

  it("leaves documents without inline images untouched and fills an empty doc", () => {
    const doc: JSONContent = { type: "doc", content: [image("attachment:a"), { type: "paragraph", content: [text("x")] }] };
    expect(normalizeImageBlocks(doc)).toEqual(doc);
    expect(normalizeImageBlocks({ type: "doc", content: [] }).content).toEqual([{ type: "paragraph" }]);
  });
});

describe("imageFilesFrom", () => {
  it("keeps only image files from a paste/drop payload", () => {
    const png = new File(["x"], "a.png", { type: "image/png" });
    const pdf = new File(["x"], "a.pdf", { type: "application/pdf" });
    const transfer = { files: [png, pdf] } as unknown as DataTransfer;
    expect(imageFilesFrom(transfer)).toEqual([png]);
    expect(imageFilesFrom(null)).toEqual([]);
  });
});

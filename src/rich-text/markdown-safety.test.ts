/**
 * User risk: Markdown imported from an older body (or pasted) can carry
 * `javascript:` links or `data:` / `file:` images. If the editor keeps them,
 * the next save re-publishes them to every learner.
 */
import { describe, expect, it } from "vitest";
import type { JSONContent } from "@tiptap/react";
import { isAllowedImageSrc, isAllowedLinkHref, sanitizeDoc } from "./markdown-safety";

const POLICY = { allowedImageSchemes: ["attachment:"] };

describe("isAllowedLinkHref", () => {
  it("allows http(s), mailto and scheme-less relative references", () => {
    for (const href of [
      "https://example.com",
      "http://example.com",
      "mailto:alice@example.com",
      "mailto:a&copy;b@x.com",
      "https://example.com/?a=1&b=2",
      "/docs",
      "/a?x=1&amp;y=2",
      "#top",
      "../a",
    ]) {
      expect(isAllowedLinkHref(href)).toBe(true);
    }
  });

  it("refuses script and data schemes, including whitespace-obfuscated ones", () => {
    for (const href of [
      "javascript:alert(1)",
      "JAVASCRIPT:x",
      "java\tscript:x",
      " javascript:x",
      "data:text/html,x",
      "vbscript:x",
      "",
      "javascript&#58;alert%281%29",
      "&#x6A;avascript:alert(1)",
      "&#106avascript:alert(1)",
      "javascript&#58alert(1)",
      "javascript&amp;#58;alert(1)",
      "javascript&colon;x",
      "javascript%3Ax",
      "https%3A/../api/x",
      "java&unknown;script:x",
      "\u0001javascript:x",
    ]) {
      expect(isAllowedLinkHref(href)).toBe(false);
    }
  });
});

describe("isAllowedImageSrc", () => {
  it("allows http(s) and host-approved schemes only", () => {
    expect(isAllowedImageSrc("https://cdn.example.com/a.png")).toBe(true);
    expect(isAllowedImageSrc("attachment:42", ["attachment:"])).toBe(true);
    expect(isAllowedImageSrc("ATTACHMENT:42", ["attachment:"])).toBe(true);
    expect(isAllowedImageSrc("attachment:42")).toBe(false);
    expect(isAllowedImageSrc("data:image/png;base64,AAAA", ["attachment:"])).toBe(false);
    expect(isAllowedImageSrc("file:///etc/passwd", ["attachment:"])).toBe(false);
    expect(isAllowedImageSrc("/api/v1/attachments/1", ["attachment:"])).toBe(false);
    expect(isAllowedImageSrc("https%3A//cdn.example.com/a.png")).toBe(false);
    expect(isAllowedImageSrc("attachment&#58;1", ["attachment:"])).toBe(false);
    expect(isAllowedImageSrc(null, ["attachment:"])).toBe(false);
  });
});

const link = (href: string) => ({ type: "link", attrs: { href } });
const image = (src: string, alt = ""): JSONContent => ({ type: "image", attrs: { src, alt } });

describe("sanitizeDoc", () => {
  it("drops unsafe link marks but keeps the text and other marks", () => {
    const doc: JSONContent = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "bad", marks: [link("javascript:alert(1)"), { type: "bold" }] },
            { type: "text", text: "ok", marks: [link("https://example.com")] },
          ],
        },
      ],
    };
    expect(sanitizeDoc(doc, POLICY).content?.[0]?.content).toEqual([
      { type: "text", text: "bad", marks: [{ type: "bold" }] },
      { type: "text", text: "ok", marks: [link("https://example.com")] },
    ]);
  });

  it("stores kept destinations exactly as parsed", () => {
    const doc: JSONContent = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "ok", marks: [link("mailto:a&copy;b@x.com")] }] }],
    };
    expect(sanitizeDoc(doc, POLICY)).toEqual(doc);
  });

  it("replaces refused images with their alt text (inline) or an alt paragraph (block)", () => {
    const doc: JSONContent = {
      type: "doc",
      content: [
        image("data:image/png;base64,AAAA", "chart"),
        image("file:///x"),
        image("attachment:1", "kept"),
        { type: "paragraph", content: [{ type: "text", text: "see " }, image("javascript:x", "logo")] },
      ],
    };
    expect(sanitizeDoc(doc, POLICY).content).toEqual([
      { type: "paragraph", content: [{ type: "text", text: "chart" }] },
      image("attachment:1", "kept"),
      { type: "paragraph", content: [{ type: "text", text: "see " }, { type: "text", text: "logo" }] },
    ]);
  });
});

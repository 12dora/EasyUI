/**
 * User risk: a code sample containing ``` or an image whose alt / source holds
 * `]`, `)` or spaces would break out of its Markdown syntax on save, mangling
 * the rest of the lesson body for every reader.
 */
import { describe, expect, it } from "vitest";
import {
  codeFence,
  escapeDestination,
  escapeLabel,
  rawImageAlt,
  renderCodeBlockMarkdown,
  renderImageMarkdown,
  titleSuffix,
  unescapeLabel,
} from "./markdown-escape";

describe("code fences", () => {
  it("uses a fence longer than any backtick run in the code (minimum 3)", () => {
    expect(codeFence("plain")).toBe("```");
    expect(codeFence("a `tick` b")).toBe("```");
    expect(codeFence("a ``` b")).toBe("````");
    expect(codeFence("`````")).toBe("``````");
  });

  it("renders a code block with language and a safe fence", () => {
    const node = { type: "codeBlock", attrs: { language: "md" }, content: [{ type: "text", text: "```js\nx\n```" }] };
    expect(renderCodeBlockMarkdown(node)).toBe("````md\n```js\nx\n```\n````");
    expect(renderCodeBlockMarkdown({ type: "codeBlock", attrs: { language: null } })).toBe("```\n\n```");
  });
});

describe("destinations, labels and titles", () => {
  it("wraps destinations with spaces, parentheses, angle brackets or backslashes in <…> without rewriting them", () => {
    expect(escapeDestination("attachment:a b(1)")).toBe("<attachment:a b(1)>");
    expect(escapeDestination("x<y>\\z")).toBe("<x\\<y\\>\\\\z>");
    expect(escapeDestination("attachment:42")).toBe("attachment:42");
    expect(escapeDestination("a\nb")).toBe("a%0Ab");
    expect(escapeDestination("https://e.com/\u0001x")).toBe("<https://e.com/\u0001x>");
  });

  it("writes & as \\& so no renderer can read a character reference into the destination", () => {
    expect(escapeDestination("mailto:a&copy;b@x.com")).toBe("mailto:a\\&copy;b@x.com");
    expect(escapeDestination("https://e.com/a b&c")).toBe("<https://e.com/a b\\&c>");
  });

  it("escapes brackets and backslashes in labels and folds line breaks", () => {
    expect(escapeLabel("a]b[c\\d")).toBe("a\\]b\\[c\\\\d");
    expect(escapeLabel("line\none")).toBe("line one");
  });

  it("unescapes labels as the exact inverse of escapeLabel", () => {
    for (const alt of ["a]b[c\\d", "\\\\", "plain", "x\\]y", "[nested [x]]"]) {
      expect(unescapeLabel(escapeLabel(alt))).toBe(alt);
    }
  });

  it("extracts the raw alt of an image token, honouring escapes and nesting", () => {
    expect(rawImageAlt("![a\\]b](x)")).toBe("a\\]b");
    expect(rawImageAlt("![a [b] c](x)")).toBe("a [b] c");
    expect(rawImageAlt("![al`]`t](x)")).toBe("al`]`t");
    expect(rawImageAlt("![a``]``b](x)")).toBe("a``]``b");
    expect(rawImageAlt("![a`b]c](x)")).toBe("a`b");
    expect(rawImageAlt("not an image")).toBeNull();
  });

  it("quotes titles with escaped quotes", () => {
    expect(titleSuffix('say "hi"')).toBe(' "say \\"hi\\""');
    expect(titleSuffix("")).toBe("");
    expect(titleSuffix(null)).toBe("");
  });

  it("renders an image with escaped alt, source and title", () => {
    const node = { type: "image", attrs: { src: "attachment:a b", alt: "x]y", title: 'T"' } };
    expect(renderImageMarkdown(node)).toBe('![x\\]y](<attachment:a b> "T\\"")');
  });
});

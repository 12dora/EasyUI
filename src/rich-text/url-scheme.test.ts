/**
 * User risk: a scheme hidden behind a character reference or percent escape
 * (`javascript&#58;x`, `https%3A/../api`) is relative to a naive check but a
 * different scheme to a renderer that decodes it. The check must refuse any
 * prefix a decoder could change, without decoding anything itself.
 */
import { describe, expect, it } from "vitest";
import { schemeOf, UNDECIDABLE_SCHEME } from "./url-scheme";

describe("schemeOf", () => {
  it("reads a plain scheme, lower-cased", () => {
    expect(schemeOf("HTTPS://example.com")).toBe("https:");
    expect(schemeOf("mailto:a&copy;b@x.com")).toBe("mailto:");
    expect(schemeOf("attachment:42")).toBe("attachment:");
  });

  it("treats references without a scheme as relative", () => {
    expect(schemeOf("/docs/a:b")).toBeNull();
    expect(schemeOf("#top")).toBeNull();
    expect(schemeOf("?q=a:b")).toBeNull();
    expect(schemeOf("/a?x=1&y=2")).toBeNull();
    expect(schemeOf("1abc:x")).toBeNull();
  });

  it("refuses &, %, whitespace or control characters before the first delimiter", () => {
    for (const raw of [
      "javascript&#58;alert(1)",
      "&#106avascript:alert(1)",
      "javascript&#58alert(1)",
      "javascript&amp;#58;alert(1)",
      "https%3A/../api/x",
      "java\tscript:x",
      "java\u007fscript:x",
      "\u0001javascript:x",
      "page&x",
    ]) {
      expect(schemeOf(raw)).toBe(UNDECIDABLE_SCHEME);
    }
  });
});

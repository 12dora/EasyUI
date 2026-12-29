import { describe, expect, it } from "vitest";

import { applyFieldSuggestion, fieldWordAt, matchQueryFields, querySegments, singleLine, type QueryField } from "./query-input-model";

const FIELDS: QueryField[] = [
  { key: "TTL", label: "标题", aliases: ["title"] },
  { key: "ABST", label: "摘要", aliases: ["abstract"] },
  { key: "TAC", label: "标题摘要权利要求", description: "标题 + 摘要 + 权利要求" },
  { key: "AN", label: "申请人", aliases: ["applicant"] },
];

describe("querySegments", () => {
  it("cuts at token and error boundaries, leaving gaps unstyled", () => {
    const text = 'TTL:散热器 AND "均热板"';
    const segments = querySegments(text, [
      { start: 0, end: 4, kind: "field" },
      { start: 8, end: 11, kind: "operator" },
      { start: 12, end: 17, kind: "phrase" },
    ], { start: 9, end: 14 });
    expect(segments.map((s) => [s.text, s.kind ?? null, s.error])).toEqual([
      ["TTL:", "field", false],
      ["散热器 ", null, false],
      ["A", "operator", false],
      ["ND", "operator", true],
      [" ", null, true],
      ['"均', "phrase", true],
      ['热板"', "phrase", false],
    ]);
    expect(segments.map((s) => s.text).join("")).toBe(text);
  });

  it("clamps out-of-range tokens and ignores empty ones", () => {
    expect(querySegments("abc", [{ start: -5, end: 99, kind: "term" }, { start: 2, end: 2, kind: "field" }])).toEqual([{ start: 0, text: "abc", kind: "term", error: false }]);
    expect(querySegments("", [], { start: 0, end: 3 })).toEqual([]);
  });
});

describe("fieldWordAt", () => {
  it("returns the word being typed before the caret, extended to its end", () => {
    expect(fieldWordAt("散热器 AND 标", 9)).toEqual({ start: 8, end: 9, word: "标" });
    expect(fieldWordAt("(tt)", 2)).toEqual({ start: 1, end: 3, word: "tt" });
  });

  it("is null after a colon, inside a phrase, at a separator, or when the word already has a colon", () => {
    expect(fieldWordAt("TTL:散热", 6)).toBeNull();
    expect(fieldWordAt('"均热', 3)).toBeNull();
    expect(fieldWordAt("AND ", 4)).toBeNull();
    expect(fieldWordAt("TTL:x", 2)).toBeNull();
    expect(fieldWordAt("标题：散", 4)).toBeNull();
  });
});

describe("matchQueryFields", () => {
  it("prefix-matches label (inserts label), key or alias (inserts key)", () => {
    expect(matchQueryFields(FIELDS, "标").map((s) => s.insert)).toEqual(["标题", "标题摘要权利要求"]);
    expect(matchQueryFields(FIELDS, "ta").map((s) => s.insert)).toEqual(["TAC"]);
    expect(matchQueryFields(FIELDS, "TI").map((s) => s.insert)).toEqual(["TTL"]);
    expect(matchQueryFields(FIELDS, "ａｐ").map((s) => s.insert)).toEqual(["AN"]);
    expect(matchQueryFields(FIELDS, "")).toEqual([]);
    expect(matchQueryFields(FIELDS, "a", 1)).toHaveLength(1);
  });
});

describe("applyFieldSuggestion / singleLine", () => {
  it("replaces the word and appends a colon, caret after the colon", () => {
    expect(applyFieldSuggestion("散热器 AND 标x", { start: 8, end: 10 }, "标题")).toEqual({ text: "散热器 AND 标题:", caret: 11 });
    expect(applyFieldSuggestion("tt 散热器", { start: 0, end: 2 }, "TTL")).toEqual({ text: "TTL: 散热器", caret: 4 });
  });

  it("folds newlines to spaces", () => {
    expect(singleLine("a\nb\r\nc\rd")).toBe("a b c d");
  });
});

/**
 * User risk: a search list that finds 王小明 for「wxm」but marks nothing (or the wrong
 * characters) makes the user doubt the hit; full-width IME input must mark the same text as
 * half-width; an unalignable or ambiguous pinyin column must still mark something, never the wrong characters.
 */
import { describe, expect, it } from "vitest";

import type { ChineseQuerySubject } from "./chinese-query";
import { highlightRanges, splitByRanges, type HighlightSubject } from "./highlight-ranges";

const MING: ChineseQuerySubject = { name: "王小明", namePinyin: "wangxiaoming", namePinyinInitials: "wxm" };
const MING_A: ChineseQuerySubject = { name: "王小明A", namePinyin: "wangxiaominga", namePinyinInitials: "wxma" };

/** 标出的文字(便于读表)。 */
function marked(query: string | readonly string[], subject: HighlightSubject, caseSensitive = false): string[] {
  const text = typeof subject === "string" ? subject : subject.name;
  return highlightRanges(query, subject, { caseSensitive }).map((r) => text.slice(r.start, r.end));
}

describe("highlightRanges — table", () => {
  const cases: [string, string | readonly string[], HighlightSubject, string[]][] = [
    ["empty query marks nothing", "  ", MING, []],
    ["name substring", "小明", MING, ["小明"]],
    ["every occurrence", "a", "Banana", ["a", "a", "a"]],
    ["case-insensitive latin", "WANG", "Wang Lei", ["Wang"]],
    ["full-width query on half-width text", "ＥＭＰ", "EMP-0042", ["EMP"]],
    ["half-width query on full-width text", "ab1", "编号ＡＢ１２", ["ＡＢ１"]],
    ["initials 1:1", "xm", MING, ["小明"]],
    ["initials whole", "wxm", MING, ["王小明"]],
    ["initials with latin char", "ma", MING_A, ["明A"]],
    ["pinyin prefix", "wang", MING, ["王"]],
    ["pinyin across characters", "xiaom", MING, ["小明"]],
    ["pinyin partial syllable", "iao", MING, ["小"]],
    ["pinyin with separators in query", "xiao ming", MING, ["小明"]],
    ["pinyin column with separators", "an", { name: "西安", namePinyin: "xi'an" }, ["安"]],
    ["pinyin without initials (DP only)", "an", { name: "西安", namePinyin: "xian" }, ["安"]],
    ["zh/ch/sh initials", "zhang", { name: "张晓", namePinyin: "zhangxiao", namePinyinInitials: "zx" }, ["张"]],
    ["latin tail in pinyin", "minga", MING_A, ["明A"]],
    ["spaces in text are skipped", "lei", { name: "王 磊", namePinyin: "wanglei", namePinyinInitials: "wl" }, ["磊"]],
    ["polyphone vs initials: retries on the pinyin column alone", "shan", { name: "单雄信", namePinyin: "shanxiongxin", namePinyinInitials: "dxx" }, ["单"]],
    ["ambiguous split without initials marks the whole name", "wan", { name: "晚安", namePinyin: "wanan" }, ["晚安"]],
    ["ambiguous split resolved by initials", "wan", { name: "晚安", namePinyin: "wanan", namePinyinInitials: "wa" }, ["晚"]],
    ["punctuation in the name takes no slot (initials)", "gl", { name: "阿依古丽·买买提", namePinyin: "ayiguli·maimaiti", namePinyinInitials: "aygl·mmt" }, ["古丽"]],
    ["punctuation in the name takes no slot (pinyin)", "guli", { name: "阿依古丽·买买提", namePinyin: "ayiguli maimaiti", namePinyinInitials: "ayglmmt" }, ["古丽"]],
    ["bracketed suffix not in the columns: whole name incl. brackets", "xm", { name: "王小明(离职)", namePinyin: "wangxiaoming", namePinyinInitials: "wxm" }, ["王小明(离职)"]],
    ["NFD text matches an NFC query", "café", "Cafe\u0301 Paris", ["Cafe\u0301"]],
    ["half-width voiced mark composes with its base", "ガ", "ｶﾞｽ会社", ["ｶﾞ"]],
    ["multi-char NFKC expansion maps to the whole source char", "株", "㈱精工", ["㈱"]],
    ["erhua falls back to whole name", "nar", { name: "哪儿", namePinyin: "nar", namePinyinInitials: "n" }, ["哪儿"]],
    ["initials length mismatch falls back to whole name", "nr", { name: "哪儿", namePinyin: "naer", namePinyinInitials: "nrr" }, ["哪儿"]],
    ["alias-only hit marks nothing in the shown text", "ming", { name: "王小明", aliases: ["Ming"] }, []],
    ["CJK query never touches pinyin", "王x", MING, []],
    ["no hit", "zzz", MING, []],
    ["several words merge", ["王", "小"], MING, ["王小"]],
    ["several words, pinyin and text", ["ming", "王"], MING, ["王", "明"]],
  ];
  it.each(cases)("%s", (_title, query, subject, expected) => {
    expect(marked(query, subject)).toEqual(expected);
  });

  it("caseSensitive only matches the exact case", () => {
    expect(marked("wang", "Wang wang", true)).toEqual(["wang"]);
    expect(marked("wang", "Wang wang")).toEqual(["Wang", "wang"]);
  });

  it("returns UTF-16 offsets that survive astral characters", () => {
    const text = "𠮷野家";
    expect(highlightRanges("野", text)).toEqual([{ start: 2, end: 3 }]);
  });
});

describe("splitByRanges", () => {
  it("splits into plain and hit parts in order", () => {
    expect(splitByRanges("王小明A", [{ start: 1, end: 3 }])).toEqual([
      { text: "王", hit: false },
      { text: "小明", hit: true },
      { text: "A", hit: false },
    ]);
  });
});

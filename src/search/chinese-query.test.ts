/**
 * User risk: a picker that only filters buries the best answer — typing「王小明」must put the
 * person called exactly that above「王小明明」, alias and code hits must not vanish, and a
 * full-width IME keyword (ｗｘｍ) must find the same people as its half-width form.
 */
import { describe, expect, it } from "vitest";

import {
  chineseHitOf,
  matchesChineseQuery,
  rankChineseHits,
  type ChineseQuerySubject,
} from "./chinese-query";

const MING: ChineseQuerySubject = {
  name: "王小明",
  namePinyin: "wangxiaoming",
  namePinyinInitials: "wxm",
  aliases: ["小明", "Ming"],
  codes: ["EMP-0042"],
};

describe("chineseHitOf — each kind", () => {
  it("exact: name or alias equals the query", () => {
    expect(chineseHitOf("王小明", MING)).toBe("exact");
    expect(chineseHitOf("小明", MING)).toBe("exact");
    expect(chineseHitOf("MING", MING)).toBe("exact");
  });

  it("alias: an alias contains the query", () => {
    expect(chineseHitOf("mi", MING)).toBe("alias");
    expect(chineseHitOf("明", { name: "张三", aliases: ["小明同学"] })).toBe("alias");
  });

  it("name: the name contains the query", () => {
    expect(chineseHitOf("小", { name: "王小明" })).toBe("name");
    expect(chineseHitOf("wang", { name: "Wang Lei" })).toBe("name");
  });

  it("code: case-insensitive ASCII substring of a code", () => {
    expect(chineseHitOf("emp-00", MING)).toBe("code");
    expect(chineseHitOf("0042", MING)).toBe("code");
    expect(chineseHitOf("x", { name: "张三", codes: ["AX-1"] })).toBe("code");
  });

  it("pinyin: full pinyin substring, separators ignored on both sides", () => {
    expect(chineseHitOf("xiaoming", MING)).toBe("pinyin");
    expect(chineseHitOf("wang xiao ming", MING)).toBe("pinyin");
    expect(chineseHitOf("wang-xiao-ming", MING)).toBe("pinyin");
    expect(chineseHitOf("xiaoming", { name: "王小明", namePinyin: "wang xiao ming" })).toBe("pinyin");
    expect(chineseHitOf("xian", { name: "西安", namePinyin: "xi'an" })).toBe("pinyin");
    expect(chineseHitOf("xi'an", { name: "西安", namePinyin: "xian" })).toBe("pinyin");
  });

  it("initials: initials substring", () => {
    expect(chineseHitOf("wxm", MING)).toBe("initials");
    expect(chineseHitOf("xm", MING)).toBe("initials");
  });

  it("returns null when nothing matches", () => {
    expect(chineseHitOf("zzz", MING)).toBeNull();
    expect(chineseHitOf("李", MING)).toBeNull();
  });

  it("best kind wins when several apply", () => {
    const both = { name: "wxm", namePinyinInitials: "wxm", codes: ["wxm1"] };
    expect(chineseHitOf("wxm", both)).toBe("exact");
    expect(chineseHitOf("wx", both)).toBe("name");
  });
});

describe("query normalisation", () => {
  it("folds full-width letters and digits", () => {
    expect(chineseHitOf("ｗｘｍ", MING)).toBe("initials");
    expect(chineseHitOf("ＷＸＭ", MING)).toBe("initials");
    expect(chineseHitOf("ＡＢ１２", { name: "x", codes: ["ab12-7"] })).toBe("code");
  });

  it("folds full-width text on the subject side too", () => {
    expect(chineseHitOf("ab12", { name: "ＡＢ１２" })).toBe("exact");
  });

  it("trims and ignores ASCII case", () => {
    expect(chineseHitOf("  WANGXIAO  ", MING)).toBe("pinyin");
    expect(chineseHitOf("　wxm　", MING)).toBe("initials");
  });

  it("a CJK or mixed CJK+ASCII query never reaches the pinyin columns", () => {
    expect(chineseHitOf("王xm", MING)).toBeNull();
    expect(chineseHitOf("明ming", MING)).toBeNull();
    // 纯拼音列里恰好含该子串也不能命中
    expect(chineseHitOf("王wang", { name: "李", namePinyin: "王wang" })).toBeNull();
  });

  it("mixed query still matches the name literally", () => {
    expect(chineseHitOf("王小明a", { name: "王小明A" })).toBe("exact");
    expect(chineseHitOf("小明a", { name: "王小明A" })).toBe("name");
  });

  it("empty or blank query matches everything as name", () => {
    expect(chineseHitOf("", MING)).toBe("name");
    expect(chineseHitOf("   ", { name: "x" })).toBe("name");
    expect(matchesChineseQuery("", { name: "" })).toBe(true);
  });

  it("punctuation-only query does not match every pinyin column", () => {
    const phonetic = { name: "王小明", namePinyin: "wangxiaoming", namePinyinInitials: "wxm" };
    expect(chineseHitOf("-", phonetic)).toBeNull();
    expect(chineseHitOf("'", phonetic)).toBeNull();
  });
});

describe("null and missing fields", () => {
  it("tolerates null pinyin, aliases and codes", () => {
    const subject: ChineseQuerySubject = {
      name: "王小明",
      namePinyin: null,
      namePinyinInitials: null,
      aliases: [null, undefined, ""],
      codes: [null, undefined, ""],
    };
    expect(chineseHitOf("小明", subject)).toBe("name");
    expect(chineseHitOf("wxm", subject)).toBeNull();
    expect(chineseHitOf("x", subject)).toBeNull();
  });

  it("does not let blank aliases or codes match anything", () => {
    expect(chineseHitOf("a", { name: "王", aliases: [""], codes: [null] })).toBeNull();
  });

  it("works with only a name", () => {
    expect(matchesChineseQuery("王", { name: "王小明" })).toBe(true);
    expect(matchesChineseQuery("li", { name: "王小明" })).toBe(false);
  });
});

describe("person / directory subjects", () => {
  const ming = { name: "王小明A", namePinyin: "wangxiaominga", namePinyinInitials: "wxma" };

  it("empty or blank keyword matches everything", () => {
    expect(matchesChineseQuery("", ming)).toBe(true);
    expect(matchesChineseQuery("   ", ming)).toBe(true);
  });

  it("latin keyword reaches pinyin, initials and the name; spaces are ignored", () => {
    expect(matchesChineseQuery("WangXiao", ming)).toBe(true);
    expect(matchesChineseQuery("WXMA", ming)).toBe(true);
    expect(matchesChineseQuery("w x m", ming)).toBe(true);
    expect(matchesChineseQuery("a", { name: "王小明A" })).toBe(true);
    expect(matchesChineseQuery("zw", { name: "Zhang Wei" })).toBe(false);
  });

  it("CJK keyword only matches the name, never the pinyin columns", () => {
    expect(matchesChineseQuery("小明", ming)).toBe(true);
    expect(matchesChineseQuery("小明", { name: "张伟", namePinyin: "zhangwei", namePinyinInitials: "zw" })).toBe(false);
    expect(matchesChineseQuery("王x", ming)).toBe(false);
  });

  it("missing pinyin columns fall back to the name", () => {
    expect(matchesChineseQuery("小明", { name: "王小明A" })).toBe(true);
    expect(matchesChineseQuery("wxm", { name: "王小明A", namePinyin: null, namePinyinInitials: null })).toBe(false);
  });

  it("apostrophe and full-width keywords reach the pinyin channel", () => {
    expect(matchesChineseQuery("xi'an", { name: "西安", namePinyin: "xian" })).toBe(true);
    expect(matchesChineseQuery("ｗｘｍ", ming)).toBe(true);
  });
});

describe("public surface", () => {
  it("exports chineseHitRank from ./search and no second person matcher", async () => {
    const search: Record<string, unknown> = await import("./index");
    expect(typeof search.chineseHitRank).toBe("function");
    expect(search.matchesPersonQuery).toBeUndefined();
    expect(search.normalizeQuery).toBeUndefined();
  });
});

describe("rankChineseHits", () => {
  interface Row {
    id: string;
    subject: ChineseQuerySubject;
  }
  const subjectOf = (row: Row) => row.subject;
  const ids = (rows: Row[]) => rows.map((row) => row.id);

  it("orders exact > alias > name > code > pinyin > initials", () => {
    const rows: Row[] = [
      { id: "initials", subject: { name: "张三", namePinyinInitials: "xm" } },
      { id: "pinyin", subject: { name: "张三", namePinyin: "zhangxm" } },
      { id: "code", subject: { name: "张三", codes: ["XM-1"] } },
      { id: "name", subject: { name: "老xm" } },
      { id: "alias", subject: { name: "张三", aliases: ["xm组"] } },
      { id: "exact", subject: { name: "XM" } },
      { id: "none", subject: { name: "张三" } },
    ];
    expect(ids(rankChineseHits("xm", rows, subjectOf))).toEqual([
      "exact",
      "alias",
      "name",
      "code",
      "pinyin",
      "initials",
    ]);
  });

  it("is stable inside a kind and puts prefix hits before contains hits", () => {
    const rows: Row[] = [
      { id: "c1", subject: { name: "老王" } },
      { id: "p1", subject: { name: "王小明" } },
      { id: "c2", subject: { name: "大王" } },
      { id: "p2", subject: { name: "王二" } },
    ];
    expect(ids(rankChineseHits("王", rows, subjectOf))).toEqual(["p1", "p2", "c1", "c2"]);
  });

  it("keeps original order for every row when the query is empty", () => {
    const rows: Row[] = [{ id: "b", subject: { name: "b" } }, { id: "a", subject: { name: "a" } }];
    expect(ids(rankChineseHits("", rows, subjectOf))).toEqual(["b", "a"]);
  });

  it("returns the original item objects without mutating the input", () => {
    const rows: Row[] = [{ id: "n", subject: { name: "老王" } }, { id: "e", subject: { name: "王" } }];
    const snapshot = [...rows];
    const out = rankChineseHits("王", rows, subjectOf);
    expect(out[0]).toBe(rows[1]);
    expect(rows).toEqual(snapshot);
  });

  it("ranks full-width keywords like their half-width form", () => {
    const rows: Row[] = [
      { id: "a", subject: { name: "甲", namePinyinInitials: "wxm" } },
      { id: "b", subject: { name: "wxm" } },
    ];
    expect(ids(rankChineseHits("ｗｘｍ", rows, subjectOf))).toEqual(["b", "a"]);
  });

  it("returns an empty list when nothing matches", () => {
    expect(rankChineseHits("zzz", [{ id: "a", subject: { name: "王" } }], subjectOf)).toEqual([]);
  });
});

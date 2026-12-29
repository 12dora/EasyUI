import { describe, expect, it } from "vitest";

import {
  applyUrlPatch,
  mergeUrlState,
  normalizeUrlState,
  parseUrlState,
  resetUrlState,
  urlParam,
  urlStateHref,
  type UrlStateSchema,
} from "./url-state";

describe("urlParam.string", () => {
  const param = urlParam.string();
  it("trims and falls back to the default when empty", () => {
    expect(param.parse(["  fire "])).toBe("fire");
    expect(param.parse(["   "])).toBe("");
    expect(param.parse([])).toBe("");
    expect(urlParam.string("all").parse([""])).toBe("all");
  });
  it("omits empty values when serialising", () => {
    expect(param.serialize("")).toEqual([]);
    expect(param.serialize(" a ")).toEqual(["a"]);
  });
});

describe("urlParam.enum", () => {
  const param = urlParam.enum(["list", "board"], "list");
  it("accepts allowed values only", () => {
    expect(param.parse(["board"])).toBe("board");
    expect(param.parse(["calendar"])).toBe("list");
    expect(param.parse([])).toBe("list");
    expect(param.serialize("board")).toEqual(["board"]);
    expect(param.serialize("calendar" as "list")).toEqual([]);
  });
});

describe("urlParam.int", () => {
  const param = urlParam.int(1, { min: 1, max: 100 });
  it("parses strict integers inside the range", () => {
    expect(param.parse(["20"])).toBe(20);
    expect(param.parse(["100"])).toBe(100);
  });
  it("falls back for NaN, partial numbers and out-of-range values", () => {
    for (const bad of ["abc", "12abc", "1.5", "1e3", "0", "101", "-3", ""]) {
      expect(param.parse([bad])).toBe(1);
    }
    expect(param.parse([])).toBe(1);
  });
  it("refuses to serialise values the URL could not read back", () => {
    expect(param.serialize(20)).toEqual(["20"]);
    for (const bad of [0, 101, Number.NaN, 1.5]) expect(param.serialize(bad)).toEqual([]);
  });
  it("allows negatives and unbounded ranges when declared", () => {
    expect(urlParam.int(0).parse(["-5"])).toBe(-5);
    expect(urlParam.int(0, { min: -10 }).parse(["-11"])).toBe(0);
  });
});

describe("urlParam.bool", () => {
  it("reads 1 / 0 and rejects everything else", () => {
    const off = urlParam.bool();
    expect(off.parse(["1"])).toBe(true);
    expect(off.parse(["0"])).toBe(false);
    expect(off.parse(["true"])).toBe(false);
    expect(urlParam.bool(true).parse(["yes"])).toBe(true);
    expect(urlParam.bool(true).parse(["0"])).toBe(false);
    expect(off.serialize(true)).toEqual(["1"]);
    expect(urlParam.bool(true).serialize(false)).toEqual(["0"]);
  });
});

describe("urlParam.isoDay", () => {
  const param = urlParam.isoDay();
  it("keeps real calendar days only", () => {
    expect(param.parse(["2026-02-28"])).toBe("2026-02-28");
    expect(param.parse(["2024-02-29"])).toBe("2024-02-29");
    expect(param.parse(["2026-02-30"])).toBeNull();
    expect(param.parse(["yesterday"])).toBeNull();
    expect(param.parse(["2026-2-3"])).toBeNull();
    expect(param.parse([])).toBeNull();
    expect(urlParam.isoDay("2026-01-01").parse(["nope"])).toBe("2026-01-01");
  });
  it("omits null and invalid days when serialising", () => {
    expect(param.serialize(null)).toEqual([]);
    expect(param.serialize("2026-02-30")).toEqual([]);
    expect(param.serialize("2026-02-28")).toEqual(["2026-02-28"]);
  });
});

describe("urlParam.list", () => {
  it("dedupes and follows the allowed order", () => {
    const param = urlParam.list(["a", "b", "c"]);
    expect(param.parse(["c", "a", "c", "x", ""])).toEqual(["a", "c"]);
    expect(param.serialize(["c", "b"])).toEqual(["b", "c"]);
    expect(param.defaultValue).toEqual([]);
  });
  it("keeps free strings in appearance order when no whitelist is given", () => {
    const param = urlParam.list();
    expect(param.parse(["z", "a", "z", ""])).toEqual(["z", "a"]);
  });
  it("compares by content", () => {
    const param = urlParam.list(["a", "b"]);
    expect(param.equals(["a"], ["a"])).toBe(true);
    expect(param.equals(["a"], ["a", "b"])).toBe(false);
    expect(param.equals(["a", "b"], ["b", "a"])).toBe(false);
  });
});

interface View {
  tab: "info" | "log";
  q: string;
  page: number;
  from: string | null;
  tags: readonly string[];
  wide: boolean;
}

const SCHEMA: UrlStateSchema<View> = {
  tab: urlParam.enum(["info", "log"], "info"),
  q: urlParam.string(),
  page: urlParam.int(1, { min: 1 }),
  from: urlParam.isoDay(),
  tags: urlParam.list(),
  wide: urlParam.bool(),
};

const DEFAULTS: View = { tab: "info", q: "", page: 1, from: null, tags: [], wide: false };

describe("parseUrlState", () => {
  it("returns a complete state of defaults for an empty query", () => {
    expect(parseUrlState("", SCHEMA)).toEqual(DEFAULTS);
  });
  it("reads every kind, with or without a leading ?", () => {
    const search = "tab=log&q=fire&page=3&from=2026-05-01&tags=a&tags=b&wide=1";
    const expected: View = { tab: "log", q: "fire", page: 3, from: "2026-05-01", tags: ["a", "b"], wide: true };
    expect(parseUrlState(search, SCHEMA)).toEqual(expected);
    expect(parseUrlState(`?${search}`, SCHEMA)).toEqual(expected);
  });
  it("falls back per key when a value is invalid", () => {
    expect(parseUrlState("tab=zzz&page=-1&from=2026-02-30&wide=maybe", SCHEMA)).toEqual(DEFAULTS);
  });
  it("ignores unknown keys", () => {
    expect(parseUrlState("foo=bar", SCHEMA)).toEqual(DEFAULTS);
  });
});

describe("prefix namespacing", () => {
  const options = { prefix: "c." };
  it("reads only prefixed keys", () => {
    expect(parseUrlState("tab=log&c.tab=info&c.q=x", SCHEMA, options)).toMatchObject({ tab: "info", q: "x" });
    expect(parseUrlState("tab=log", SCHEMA, options).tab).toBe("info");
  });
  it("writes prefixed keys and leaves the other widget's keys alone", () => {
    const next: View = { ...DEFAULTS, tab: "log", page: 2 };
    expect(mergeUrlState("tab=log&q=other", next, SCHEMA, options)).toBe("tab=log&q=other&c.tab=log&c.page=2");
  });
});

describe("mergeUrlState", () => {
  it("removes values equal to the defaults", () => {
    expect(mergeUrlState("tab=log&page=2", DEFAULTS, SCHEMA)).toBe("");
  });
  it("cleans invalid values left in the address bar once rewritten", () => {
    expect(mergeUrlState("tab=zzz", DEFAULTS, SCHEMA)).toBe("");
  });
  it("preserves unowned params and their order, rewriting owned keys in place", () => {
    const scoped: UrlStateSchema<{ tab: "info" | "log"; page: number }> = {
      tab: SCHEMA.tab,
      page: SCHEMA.page,
    };
    expect(mergeUrlState("a=1&tab=info&b=2&page=5&c=3", { tab: "log", page: 6 }, scoped)).toBe(
      "a=1&tab=log&b=2&page=6&c=3",
    );
    // owned key reset to default disappears; neighbours keep their order
    expect(mergeUrlState("a=1&tab=log&b=2", { tab: "info", page: 1 }, scoped)).toBe("a=1&b=2");
  });
  it("appends newly non-default keys in schema order", () => {
    const next: View = { ...DEFAULTS, wide: true, q: "x", tab: "log" };
    expect(mergeUrlState("z=9", next, SCHEMA)).toBe("z=9&tab=log&q=x&wide=1");
  });
  it("writes multi-values as repeated keys and collapses duplicates of the old query", () => {
    const next: View = { ...DEFAULTS, tags: ["a", "b,c"] };
    expect(mergeUrlState("tags=old&tags=older&k=1", next, SCHEMA)).toBe("tags=a&tags=b%2Cc&k=1");
  });
  it("accepts a leading ? in the current query", () => {
    expect(mergeUrlState("?k=1", { ...DEFAULTS, page: 2 }, SCHEMA)).toBe("k=1&page=2");
  });
});

describe("mergeUrlState keeps unowned params verbatim", () => {
  it("does not turn a valueless param into `key=`", () => {
    expect(mergeUrlState("?debug&tab=log", { ...DEFAULTS, tab: "log", page: 2 }, SCHEMA)).toBe(
      "debug&tab=log&page=2",
    );
    expect(mergeUrlState("debug&tab=log", DEFAULTS, SCHEMA)).toBe("debug");
  });
  it("does not re-encode %20, + or slashes", () => {
    expect(mergeUrlState("k=a%20b&x=a+b&next=/a/b&tab=info", { ...DEFAULTS, tab: "log" }, SCHEMA)).toBe(
      "k=a%20b&x=a+b&next=/a/b&tab=log",
    );
  });
  it("still recognises owned keys written with percent-encoding, and drops empty segments", () => {
    expect(mergeUrlState("a=1&&t%61b=log&b", DEFAULTS, SCHEMA)).toBe("a=1&b");
  });
  it("encodes only the values it writes", () => {
    expect(mergeUrlState("k=a%20b", { ...DEFAULTS, q: "a b&c" }, SCHEMA)).toBe("k=a%20b&q=a+b%26c");
  });
});

describe("normalizeUrlState", () => {
  it("round-trips every value through parse(serialize(v))", () => {
    const dirty = { tab: "log", q: "  x ", page: 0, from: "2026-02-30", tags: ["b", "a"], wide: true } as View;
    expect(normalizeUrlState(dirty, SCHEMA)).toEqual({
      tab: "log",
      q: "x",
      page: 1,
      from: null,
      tags: ["b", "a"],
      wide: true,
    });
  });
  it("applies whitelist order to lists and falls back to the default for unwritable values", () => {
    const schema: UrlStateSchema<{ s: readonly string[]; n: number }> = {
      s: urlParam.list(["a", "b", "c"]),
      n: urlParam.int(5, { max: 9 }),
    };
    expect(normalizeUrlState({ s: ["c", "x", "a"], n: 12 }, schema)).toEqual({ s: ["a", "c"], n: 5 });
  });
});

describe("urlStateHref", () => {
  it("joins pathname and query, dropping ? when nothing is left", () => {
    expect(urlStateHref("/zh-CN/app", "k=1", { ...DEFAULTS, tab: "log" }, SCHEMA)).toBe("/zh-CN/app?k=1&tab=log");
    expect(urlStateHref("/zh-CN/app", "tab=log", DEFAULTS, SCHEMA)).toBe("/zh-CN/app");
  });
});

describe("applyUrlPatch / resetUrlState", () => {
  it("merges a patch and ignores undefined values", () => {
    expect(applyUrlPatch(DEFAULTS, { page: 4, q: undefined })).toEqual({ ...DEFAULTS, page: 4 });
  });
  it("resets chosen keys or everything", () => {
    const dirty: View = { ...DEFAULTS, tab: "log", page: 9, q: "x" };
    expect(resetUrlState(dirty, SCHEMA, ["page"])).toEqual({ ...dirty, page: 1 });
    expect(resetUrlState(dirty, SCHEMA)).toEqual(DEFAULTS);
  });
});

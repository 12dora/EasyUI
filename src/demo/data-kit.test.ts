import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { DEMO_FIXTURE_MARKER, atDaysAgo, daysAgo, matchesKeyword, multi, paginate, pick, seeded, sequence, sortRows } from "./data-kit";

const q = (text: string) => new URLSearchParams(text);
const rows = Array.from({ length: 45 }, (_, i) => ({ id: i + 1, name: `n${i + 1}`, score: i % 5 }));

describe("paginate", () => {
  it("defaults to page 1, size 20", () => {
    const page = paginate(rows, q(""));
    expect(page).toMatchObject({ page: 1, pageSize: 20, total: 45 });
    expect(page.items).toHaveLength(20);
    expect(page.items[0]?.id).toBe(1);
  });

  it("slices later and partial pages", () => {
    expect(paginate(rows, q("page=3&pageSize=20")).items.map((r) => r.id)).toEqual([41, 42, 43, 44, 45]);
    expect(paginate(rows, q("page=9")).items).toEqual([]);
  });

  it("falls back on invalid numbers and clamps to maxSize", () => {
    expect(paginate(rows, q("page=0&pageSize=abc"))).toMatchObject({ page: 1, pageSize: 20 });
    expect(paginate(rows, q("page=-2&pageSize=-5"))).toMatchObject({ page: 1, pageSize: 20 });
    expect(paginate(rows, q("pageSize=500")).pageSize).toBe(100);
    expect(paginate(rows, q("pageSize=500"), { maxSize: 30 }).pageSize).toBe(30);
  });

  it("honours custom keys and default size", () => {
    const page = paginate(rows, q("p=2&limit=10"), { pageKey: "p", sizeKey: "limit" });
    expect(page).toMatchObject({ page: 2, pageSize: 10 });
    expect(page.items[0]?.id).toBe(11);
    expect(paginate(rows, q(""), { defaultSize: 5 }).items).toHaveLength(5);
  });

  it("sorts by ?sort= before slicing, or not at all with sortKey:false", () => {
    expect(paginate(rows, q("sort=id:desc&pageSize=2")).items.map((r) => r.id)).toEqual([45, 44]);
    expect(paginate(rows, q("order=id:desc&pageSize=1"), { sortKey: "order" }).items[0]?.id).toBe(45);
    expect(paginate(rows, q("sort=id:desc&pageSize=1"), { sortKey: false }).items[0]?.id).toBe(1);
  });

  it("does not mutate the input", () => {
    const copy = [...rows];
    paginate(rows, q("sort=id:desc"));
    expect(rows).toEqual(copy);
  });
});

describe("sortRows", () => {
  const data = [{ k: 2 }, { k: null }, { k: 1 }, {}, { k: 3 }];

  it("sorts ascending with an explicit :asc, empty values last", () => {
    expect(sortRows(data, "k:asc").map((r) => (r as { k?: number | null }).k ?? null)).toEqual([1, 2, 3, null, null]);
  });

  it("treats a missing direction as descending, like EasyUI parseSort", () => {
    expect(sortRows(data, "k").map((r) => (r as { k?: number | null }).k ?? null)).toEqual([3, 2, 1, null, null]);
  });

  it("keeps empty values last when descending", () => {
    expect(sortRows(data, "k:desc").map((r) => (r as { k?: number | null }).k ?? null)).toEqual([3, 2, 1, null, null]);
  });

  it("sorts strings and is a plain copy without a sort key", () => {
    expect(sortRows([{ k: "b" }, { k: "a" }], "k:asc")).toEqual([{ k: "a" }, { k: "b" }]);
    expect(sortRows(data, null)).toEqual(data);
    expect(sortRows(data, ":asc")).toEqual(data);
    expect(sortRows(data, undefined)).not.toBe(data);
  });
});

describe("multi", () => {
  it("splits comma separated values", () => {
    expect(multi(q("status=a,b,,c"), "status")).toEqual(["a", "b", "c"]);
  });

  it("returns null when absent or empty", () => {
    expect(multi(q(""), "status")).toBeNull();
    expect(multi(q("status="), "status")).toBeNull();
    expect(multi(q("status=,"), "status")).toBeNull();
  });
});

describe("matchesKeyword", () => {
  const subject = { name: "王小明", namePinyin: "wangxiaoming", namePinyinInitials: "wxm", codes: ["EMP-007"] };

  it("matches everything for an empty keyword", () => {
    expect(matchesKeyword(null, ["x"])).toBe(true);
    expect(matchesKeyword("  ", [])).toBe(true);
  });

  it("matches any field case-insensitively, and skips nullish fields", () => {
    expect(matchesKeyword("ACME", [null, undefined, "Acme Ltd"])).toBe(true);
    expect(matchesKeyword("zzz", [null, "Acme Ltd"])).toBe(false);
  });

  it("folds full-width characters", () => {
    expect(matchesKeyword("ＡＣＭＥ", ["acme corp"])).toBe(true);
  });

  it("uses the Chinese subject for pinyin, initials and codes", () => {
    expect(matchesKeyword("wangxiao", ["王小明"], subject)).toBe(true);
    expect(matchesKeyword("wxm", [], subject)).toBe(true);
    expect(matchesKeyword("emp-00", [], subject)).toBe(true);
    expect(matchesKeyword("lisi", ["王小明"], subject)).toBe(false);
  });

  it("does not match pinyin without a subject", () => {
    expect(matchesKeyword("wxm", ["王小明"])).toBe(false);
  });
});

describe("seeded / pick", () => {
  it("is deterministic per seed and in [0, 1)", () => {
    const a = seeded(42);
    const b = seeded(42);
    const first = Array.from({ length: 5 }, () => a());
    expect(first).toEqual(Array.from({ length: 5 }, () => b()));
    expect(first.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(first).not.toEqual(Array.from({ length: 5 }, seeded(43)));
  });

  it("pick returns members, reproducibly, and clamps rng()===1-ish values", () => {
    const list = ["a", "b", "c"];
    const rng = seeded(7);
    const picked = Array.from({ length: 20 }, () => pick(rng, list));
    expect(picked.every((v) => list.includes(v))).toBe(true);
    expect(picked).toEqual(Array.from({ length: 20 }, ((r) => () => pick(r, list))(seeded(7))));
    expect(pick(() => 0.9999999, list)).toBe("c");
    expect(pick(() => 0, list)).toBe("a");
  });

  it("pick throws on an empty list", () => {
    expect(() => pick(Math.random, [])).toThrow(RangeError);
  });
});

describe("daysAgo / atDaysAgo (Asia/Shanghai has no DST)", () => {
  it("does pure calendar math across month and year ends", () => {
    expect(daysAgo("2026-10-16", 0)).toBe("2026-10-16");
    expect(daysAgo("2026-10-16", 16)).toBe("2026-09-30");
    expect(daysAgo("2026-01-02", 3)).toBe("2025-12-30");
    expect(daysAgo("2026-03-01", 1)).toBe("2026-02-28");
    expect(daysAgo("2026-10-16", -15)).toBe("2026-10-31");
  });

  it("rejects an invalid today", () => {
    expect(() => daysAgo("2026-02-30", 1)).toThrow(RangeError);
  });

  it("builds an ISO time with the +08:00 offset by default", () => {
    expect(atDaysAgo("2026-10-16", 2, "09:30")).toBe("2026-10-14T09:30:00+08:00");
    expect(atDaysAgo("2026-10-16", 0, "00:00")).toBe("2026-10-16T00:00:00+08:00");
  });

  it("takes the offset from the given zone", () => {
    expect(atDaysAgo("2026-10-16", 1, "08:00", "UTC")).toBe("2026-10-15T08:00:00+00:00");
    expect(atDaysAgo("2026-01-16", 0, "08:00", "America/New_York")).toBe("2026-01-16T08:00:00-05:00");
    expect(atDaysAgo("2026-07-16", 0, "08:00", "America/New_York")).toBe("2026-07-16T08:00:00-04:00");
    expect(atDaysAgo("2026-10-16", 0, "08:00", "Asia/Kolkata")).toBe("2026-10-16T08:00:00+05:30");
  });

  it("round-trips to the intended instant", () => {
    expect(new Date(atDaysAgo("2026-10-16", 0, "08:00")).toISOString()).toBe("2026-10-16T00:00:00.000Z");
  });

  it("rejects a malformed time", () => {
    expect(() => atDaysAgo("2026-10-16", 0, "25:00")).toThrow(RangeError);
  });
});

describe("sequence", () => {
  it("counts up from start with the prefix", () => {
    const next = sequence("cus-", 5);
    expect([next(), next(), next()]).toEqual(["cus-5", "cus-6", "cus-7"]);
  });

  it("starts at 1 by default and generators are independent", () => {
    const a = sequence("a");
    const b = sequence("a");
    expect([a(), a(), b()]).toEqual(["a1", "a2", "a1"]);
  });
});

describe("DEMO_FIXTURE_MARKER", () => {
  it("与 easyui-check-demo-bundle 的默认标记一致", () => {
    const script = readFileSync(new URL("../../scripts/check-demo-bundle.mjs", import.meta.url), "utf8");
    expect(script).toContain(`DEFAULT_MARKER = "${DEMO_FIXTURE_MARKER}"`);
  });
});

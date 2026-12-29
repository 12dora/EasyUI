import { describe, expect, it } from "vitest";

import { pruneHeights, windowSegments } from "./table-cards-window";

describe("table-cards-window", () => {
  it("pruneHeights 只留当前行的高度,没有过期项时原样返回", () => {
    const rows = [{ id: "a" }, { id: "b" }];
    const keys = new Map(rows.map((row) => [row, row.id] as const));
    const kept = new Map([["a", 100]]);
    expect(pruneHeights(kept, rows, keys)).toBe(kept);
    const stale = new Map([
      ["a", 100],
      ["gone", 90],
    ]);
    expect([...pruneHeights(stale, rows, keys)]).toEqual([["a", 100]]);
  });

  it("windowSegments 合并窗口与钉住的行,其余收成占位块", () => {
    expect(windowSegments(10, { start: 4, end: 6 }, [0, 5, 9])).toEqual([
      { kind: "row", index: 0 },
      { kind: "gap", from: 1, to: 4, slot: 0 },
      { kind: "row", index: 4 },
      { kind: "row", index: 5 },
      { kind: "gap", from: 6, to: 9, slot: 1 },
      { kind: "row", index: 9 },
    ]);
  });
});

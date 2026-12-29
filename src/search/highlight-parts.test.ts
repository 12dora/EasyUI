/**
 * User risk: a large in-memory table recomputes every visible cell's highlight on each keystroke, and a cache keyed too
 * loosely would show one row's highlight on another (same text, different pinyin column / case mode).
 */
import { beforeEach, describe, expect, it } from "vitest";

import { clearHighlightPartsCache, highlightPartsCacheSize, highlightPartsOf } from "./highlight-ranges";

beforeEach(() => clearHighlightPartsCache());

describe("highlightPartsOf", () => {
  it("returns the same shared parts for the same inputs", () => {
    const first = highlightPartsOf({ text: "王小明", query: "小" });
    const second = highlightPartsOf({ text: "王小明", query: "小" });
    expect(first).toEqual([
      { text: "王", hit: false },
      { text: "小", hit: true },
      { text: "明", hit: false },
    ]);
    expect(second).toBe(first);
    expect(highlightPartsCacheSize()).toBe(1);
  });

  it("caches misses as null", () => {
    expect(highlightPartsOf({ text: "王小明", query: "zzz" })).toBeNull();
    expect(highlightPartsOf({ text: "王小明", query: "zzz" })).toBeNull();
    expect(highlightPartsCacheSize()).toBe(1);
  });

  it("keys on pinyin columns, case mode and keyword list", () => {
    const withPinyin = highlightPartsOf({ text: "王小明", query: "wxm", namePinyin: "wangxiaoming", namePinyinInitials: "wxm" });
    const without = highlightPartsOf({ text: "王小明", query: "wxm" });
    expect(withPinyin).not.toBeNull();
    expect(without).toBeNull();
    expect(highlightPartsOf({ text: "Wang", query: "wang", caseSensitive: true })).toBeNull();
    expect(highlightPartsOf({ text: "Wang", query: "wang" })).not.toBeNull();
    expect(highlightPartsOf({ text: "王小明", query: ["王", "明"] })).toHaveLength(3);
    expect(highlightPartsOf({ text: "王小明", query: "王" })).toHaveLength(2);
  });

  it("stays bounded", () => {
    for (let index = 0; index < 5000; index += 1) highlightPartsOf({ text: `row-${index}`, query: "row" });
    expect(highlightPartsCacheSize()).toBeLessThanOrEqual(4096);
  });

  it("evicts the oldest entries at the cap and keeps the latest window cached", () => {
    const parts: (readonly unknown[] | null)[] = [];
    for (let index = 0; index < 4200; index += 1) parts.push(highlightPartsOf({ text: `row-${index}`, query: "row" }));
    expect(highlightPartsCacheSize()).toBe(4096);
    // 最近 4096 条(含溢出前刚写入的那些)都还命中,拿到的是同一个共享数组。
    for (let index = 4200 - 4096; index < 4200; index += 1) {
      expect(highlightPartsOf({ text: `row-${index}`, query: "row" })).toBe(parts[index]);
    }
    // 最早写入的已被挤掉:再取得到同样内容的新数组。
    const again = highlightPartsOf({ text: "row-0", query: "row" });
    expect(again).toEqual(parts[0]);
    expect(again).not.toBe(parts[0]);
  });

  it("keeps only the current keyword's entries", () => {
    highlightPartsOf({ text: "王小明", query: "王" });
    highlightPartsOf({ text: "李四", query: "王" });
    expect(highlightPartsCacheSize()).toBe(2);
    highlightPartsOf({ text: "王小明", query: "明" });
    expect(highlightPartsCacheSize()).toBe(1);
  });
});

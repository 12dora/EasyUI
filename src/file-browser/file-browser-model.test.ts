/**
 * User risk: folders mixed into files, Shift-click selecting the wrong range, history jumping to a stale folder,
 * status bar sizes that do not add up.
 */
import { describe, expect, it } from "vitest";

import { keyIntent } from "./file-browser-keys";
import {
  canGoBack,
  canGoForward,
  filterEntries,
  formatFileSize,
  historyCurrent,
  historyGo,
  historyInit,
  historyVisit,
  moveIndex,
  pruneSelection,
  rangeKeys,
  selectAll,
  selectionTotals,
  selectOnly,
  selectRange,
  sortEntries,
  toggleKey,
  toggleSort,
} from "./file-browser-model";
import type { FileEntry } from "./types";

const E = (name: string, kind: FileEntry["kind"] = "file", size?: number, modified?: string): FileEntry => ({ key: `/r/${name}`, name, kind, size, modified });

const ENTRIES: FileEntry[] = [E("b.txt", "file", 10, "2026-01-02 00:00"), E("文件10", "file", 5), E("Zeta", "dir"), E("文件2", "file", 300, "2026-01-01 00:00"), E("alpha", "dir"), E("a.txt", "file", 20, "2026-03-01 00:00")];

const names = (entries: readonly FileEntry[]) => entries.map((entry) => entry.name);

describe("sort", () => {
  it("folders first, then natural name order (zh-Hans-CN collation: Han before Latin)", () => {
    expect(names(sortEntries(ENTRIES))).toEqual(["alpha", "Zeta", "文件2", "文件10", "a.txt", "b.txt"]);
  });
  it("desc keeps folders on top", () => {
    expect(names(sortEntries(ENTRIES, { key: "name", dir: "desc" }))).toEqual(["Zeta", "alpha", "b.txt", "a.txt", "文件10", "文件2"]);
  });
  it("by size and by modified; ties fall back to name", () => {
    expect(names(sortEntries(ENTRIES, { key: "size", dir: "asc" })).slice(2)).toEqual(["文件10", "b.txt", "a.txt", "文件2"]);
    expect(names(sortEntries(ENTRIES, { key: "modified", dir: "desc" })).slice(2)).toEqual(["a.txt", "b.txt", "文件2", "文件10"]);
  });
  it("header click toggles direction, another column starts ascending", () => {
    expect(toggleSort({ key: "name", dir: "asc" }, "name")).toEqual({ key: "name", dir: "desc" });
    expect(toggleSort({ key: "name", dir: "desc" }, "size")).toEqual({ key: "size", dir: "asc" });
  });
  it("search filters by name, case-insensitive", () => {
    expect(names(filterEntries(ENTRIES, " TXT "))).toEqual(["b.txt", "a.txt"]);
    expect(filterEntries(ENTRIES, "")).toBe(ENTRIES);
  });
  it("search folds full-width input and matches host pinyin / initials", () => {
    const report: FileEntry = { key: "/r/财务报表.xlsx", name: "财务报表.xlsx", kind: "file", namePinyin: "cai wu bao biao", namePinyinInitials: "cwbb" };
    const list = [...ENTRIES, report];
    expect(names(filterEntries(list, "ＴＸＴ"))).toEqual(["b.txt", "a.txt"]);
    expect(names(filterEntries(list, "文件１０"))).toEqual(["文件10"]);
    expect(names(filterEntries(list, "caiwu"))).toEqual(["财务报表.xlsx"]);
    expect(names(filterEntries(list, "ＣＷＢＢ"))).toEqual(["财务报表.xlsx"]);
    expect(names(filterEntries(list, "报表"))).toEqual(["财务报表.xlsx"]);
  });
});

describe("selection", () => {
  const order = ["a", "b", "c", "d", "e"];
  it("range from anchor, both directions", () => {
    expect(rangeKeys(order, "b", "d")).toEqual(["b", "c", "d"]);
    expect(rangeKeys(order, "d", "b")).toEqual(["b", "c", "d"]);
    expect(rangeKeys(order, null, "c")).toEqual(["c"]);
    expect(rangeKeys(order, "a", "zz")).toEqual([]);
  });
  it("shift-click replaces with the range and keeps the anchor; shift+cmd adds", () => {
    const start = selectOnly("b");
    const ranged = selectRange(start, order, "d");
    expect(ranged).toEqual({ keys: ["b", "c", "d"], anchor: "b" });
    expect(selectRange(ranged, order, "a")).toEqual({ keys: ["a", "b"], anchor: "b" });
    const toggled = toggleKey(ranged, "e");
    expect(selectRange(toggled, order, "e", true).keys).toEqual(["b", "c", "d", "e"]);
  });
  it("toggle adds / removes and moves the anchor", () => {
    expect(toggleKey({ keys: ["a"], anchor: "a" }, "c")).toEqual({ keys: ["a", "c"], anchor: "c" });
    expect(toggleKey({ keys: ["a", "c"], anchor: "c" }, "a")).toEqual({ keys: ["c"], anchor: "a" });
  });
  it("select all and prune", () => {
    expect(selectAll(order).keys).toEqual(order);
    const state = { keys: ["a", "x"], anchor: "x" };
    expect(pruneSelection(state, order)).toEqual({ keys: ["a"], anchor: null });
    const same = { keys: ["a"], anchor: "a" };
    expect(pruneSelection(same, order)).toBe(same);
  });
  it("arrow index clamps and starts at an edge", () => {
    expect(moveIndex(-1, 1, 5)).toBe(0);
    expect(moveIndex(-1, -1, 5)).toBe(4);
    expect(moveIndex(4, 1, 5)).toBe(4);
    expect(moveIndex(1, 4, 5)).toBe(4);
    expect(moveIndex(0, 1, 0)).toBe(-1);
  });
});

describe("history", () => {
  it("visit truncates forward, go moves within the stack", () => {
    let h = historyInit("/");
    h = historyVisit(h, "/a");
    h = historyVisit(h, "/a/b");
    expect(historyVisit(h, "/a/b")).toBe(h);
    h = historyGo(h, -1);
    expect(historyCurrent(h)).toBe("/a");
    expect(canGoForward(h)).toBe(true);
    h = historyVisit(h, "/c");
    expect(h.stack).toEqual(["/", "/a", "/c"]);
    expect(canGoForward(h)).toBe(false);
    expect(canGoBack(h)).toBe(true);
    expect(historyGo(historyInit("/"), -1).index).toBe(0);
  });
});

describe("totals and size", () => {
  it("sums only selected files with a size", () => {
    expect(selectionTotals(ENTRIES, ["/r/a.txt", "/r/b.txt", "/r/alpha"])).toEqual({ count: 6, selected: 3, bytes: 30 });
    expect(selectionTotals(ENTRIES, ["/r/alpha"]).bytes).toBeNull();
  });
  it("formats bytes", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(1536)).toBe("1.5 KB");
    expect(formatFileSize(13002342)).toBe("12.4 MB");
    expect(formatFileSize(1024 * 1024)).toBe("1 MB");
    expect(formatFileSize(null)).toBe("—");
    expect([512, null].map(formatFileSize)).toEqual(["512 B", "—"]);
  });
});

describe("keyboard map", () => {
  const base = { shiftKey: false, altKey: false, ctrlKey: false, metaKey: false };
  const list = { columns: 1, view: "list" as const };
  it("maps Finder keys", () => {
    expect(keyIntent({ ...base, key: "ArrowDown", shiftKey: true }, list)).toEqual({ type: "move", delta: 1, extend: true });
    expect(keyIntent({ ...base, key: "ArrowDown" }, { columns: 4, view: "icons" })).toEqual({ type: "move", delta: 4, extend: false });
    expect(keyIntent({ ...base, key: "ArrowUp", metaKey: true }, list)).toEqual({ type: "up" });
    expect(keyIntent({ ...base, key: "ArrowLeft", altKey: true }, list)).toEqual({ type: "history", delta: -1 });
    expect(keyIntent({ ...base, key: "ArrowLeft" }, list)).toBeNull();
    expect(keyIntent({ ...base, key: "a", ctrlKey: true }, list)).toEqual({ type: "selectAll" });
    expect(keyIntent({ ...base, key: "a" }, list)).toBeNull();
    expect(keyIntent({ ...base, key: "Backspace" }, list)).toEqual({ type: "up" });
    expect(keyIntent({ ...base, key: "F10", shiftKey: true }, list)).toEqual({ type: "menu" });
    expect(keyIntent({ ...base, key: "toString" }, list)).toBeNull();
  });
});

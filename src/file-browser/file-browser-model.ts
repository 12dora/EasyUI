/**
 * FileBrowser pure model: sorting, filtering, Finder-style selection math, history stack and status totals.
 * No React, no DOM — everything here is unit-tested directly.
 */
import { formatFileSize as formatBytes } from "../file-size";
import { toInstant } from "../format-date";
import { matchesChineseQuery } from "../search/chinese-query";
import type { FileEntry, FileSort } from "./types";

const COLLATOR = new Intl.Collator("zh-Hans-CN", { numeric: true, sensitivity: "base" });

export const DEFAULT_FILE_SORT: FileSort = { key: "name", dir: "asc" };

function isFolder(entry: FileEntry): boolean {
  return entry.kind === "dir";
}

function timeOf(value: FileEntry["modified"]): number {
  const time = toInstant(value)?.getTime();
  return time !== undefined && Number.isFinite(time) ? time : Number.NEGATIVE_INFINITY;
}

function sizeOf(entry: FileEntry): number {
  return typeof entry.size === "number" && Number.isFinite(entry.size) ? entry.size : -1;
}

function compareByKey(a: FileEntry, b: FileEntry, key: FileSort["key"]): number {
  if (key === "size") return sizeOf(a) - sizeOf(b);
  if (key === "modified") {
    const ta = timeOf(a.modified);
    const tb = timeOf(b.modified);
    return ta === tb ? 0 : ta < tb ? -1 : 1;
  }
  return 0;
}

/** Folders first (in both directions, like Finder's "keep folders on top"), then the sort key, then name. */
function compareEntries(a: FileEntry, b: FileEntry, sort: FileSort = DEFAULT_FILE_SORT): number {
  const folderOrder = Number(isFolder(b)) - Number(isFolder(a));
  if (folderOrder !== 0) return folderOrder;
  const sign = sort.dir === "desc" ? -1 : 1;
  const primary = compareByKey(a, b, sort.key);
  if (primary !== 0) return primary * sign;
  const byName = COLLATOR.compare(a.name, b.name);
  return (byName !== 0 ? byName : COLLATOR.compare(a.key, b.key)) * (sort.key === "name" ? sign : 1);
}

export function sortEntries(entries: readonly FileEntry[], sort: FileSort = DEFAULT_FILE_SORT): FileEntry[] {
  return [...entries].sort((a, b) => compareEntries(a, b, sort));
}

/** Click on a column header: same column flips direction, another column starts ascending. */
export function toggleSort(current: FileSort, key: FileSort["key"]): FileSort {
  if (current.key !== key) return { key, dir: "asc" };
  return { key, dir: current.dir === "asc" ? "desc" : "asc" };
}

/** Search in this folder: the library Chinese matcher (NFKC, case-insensitive substring, optional pinyin / initials). */
export function filterEntries(entries: readonly FileEntry[], query: string): readonly FileEntry[] {
  if (!query.trim()) return entries;
  return entries.filter((entry) => matchesChineseQuery(query, { name: entry.name, namePinyin: entry.namePinyin, namePinyinInitials: entry.namePinyinInitials }));
}

// ---------------------------------------------------------------- selection

export interface SelectionState {
  keys: readonly string[];
  /** Shift-click range anchor (last plain / toggle click). */
  anchor: string | null;
}

export const EMPTY_SELECTION: SelectionState = { keys: [], anchor: null };

export function selectOnly(key: string): SelectionState {
  return { keys: [key], anchor: key };
}

/** Ctrl / Cmd + click: toggle one key, the anchor moves to it. */
export function toggleKey(state: SelectionState, key: string): SelectionState {
  const has = state.keys.includes(key);
  return { keys: has ? state.keys.filter((k) => k !== key) : [...state.keys, key], anchor: key };
}

/** Keys from `anchor` to `key` inclusive, in display order. Missing anchor = just `key`. */
export function rangeKeys(order: readonly string[], anchor: string | null, key: string): string[] {
  const to = order.indexOf(key);
  if (to < 0) return [];
  const from = anchor === null ? -1 : order.indexOf(anchor);
  if (from < 0) return [key];
  const [lo, hi] = from <= to ? [from, to] : [to, from];
  return order.slice(lo, hi + 1);
}

/**
 * Shift + click: the range anchor..key replaces the selection (anchor kept). With `additive`
 * (Shift + Cmd) the range is added to the existing selection.
 */
export function selectRange(state: SelectionState, order: readonly string[], key: string, additive = false): SelectionState {
  const anchor = state.anchor !== null && order.includes(state.anchor) ? state.anchor : key;
  const range = rangeKeys(order, anchor, key);
  const keys = additive ? unique([...state.keys, ...range]) : range;
  return { keys, anchor };
}

export function selectAll(order: readonly string[]): SelectionState {
  return { keys: [...order], anchor: order[0] ?? null };
}

/** Drops keys that are no longer listed (entries reloaded); returns the same object when nothing changed. */
export function pruneSelection(state: SelectionState, order: readonly string[]): SelectionState {
  const known = new Set(order);
  const keys = state.keys.filter((key) => known.has(key));
  const anchor = state.anchor !== null && known.has(state.anchor) ? state.anchor : null;
  if (keys.length === state.keys.length && anchor === state.anchor) return state;
  return { keys, anchor };
}

export function unique(keys: readonly string[]): string[] {
  return [...new Set(keys)];
}

export function sameKeys(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((key) => set.has(key));
}

/** Arrow-key target index, clamped to the list. `current < 0` starts at the first / last item. */
export function moveIndex(current: number, delta: number, length: number): number {
  if (length <= 0) return -1;
  if (current < 0) return delta < 0 ? length - 1 : 0;
  return Math.min(length - 1, Math.max(0, current + delta));
}

// ---------------------------------------------------------------- history

export interface HistoryState {
  stack: readonly string[];
  index: number;
}

export const HISTORY_LIMIT = 100;

export function historyInit(path: string): HistoryState {
  return { stack: [path], index: 0 };
}

export function historyCurrent(state: HistoryState): string | undefined {
  return state.stack[state.index];
}

/** A new location (crumb, open, up, or a host-driven path change): truncates the forward part. */
export function historyVisit(state: HistoryState, path: string): HistoryState {
  if (historyCurrent(state) === path) return state;
  const stack = [...state.stack.slice(0, state.index + 1), path].slice(-HISTORY_LIMIT);
  return { stack, index: stack.length - 1 };
}

export function historyGo(state: HistoryState, delta: -1 | 1): HistoryState {
  const index = state.index + delta;
  if (index < 0 || index >= state.stack.length) return state;
  return { stack: state.stack, index };
}

export function canGoBack(state: HistoryState): boolean {
  return state.index > 0;
}

export function canGoForward(state: HistoryState): boolean {
  return state.index < state.stack.length - 1;
}

// ---------------------------------------------------------------- totals

export interface SelectionTotals {
  count: number;
  selected: number;
  /** Sum of known sizes of selected non-folder entries; null when none of them has a size. */
  bytes: number | null;
}

export function selectionTotals(entries: readonly FileEntry[], keys: readonly string[]): SelectionTotals {
  const chosen = new Set(keys);
  let selected = 0;
  let bytes: number | null = null;
  for (const entry of entries) {
    if (!chosen.has(entry.key)) continue;
    selected += 1;
    if (entry.kind !== "dir" && typeof entry.size === "number" && Number.isFinite(entry.size)) bytes = (bytes ?? 0) + entry.size;
  }
  return { count: entries.length, selected, bytes };
}

/** 512 B · 1.5 KB · 12.4 MB;缺值与非法值为「—」。只收一个参数,可直接当 `map` 回调。 */
export function formatFileSize(bytes: number | null | undefined): string {
  return formatBytes(bytes);
}

/** Upper-case extension of a file name ("report.PDF" → "PDF"); "" when there is none or the name starts with the only dot. */
export function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return "";
  return name.slice(dot + 1).toUpperCase();
}

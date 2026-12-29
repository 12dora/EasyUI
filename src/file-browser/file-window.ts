"use client";

/**
 * Windowing of large folders for both item views. Above `FILE_WINDOW_THRESHOLD` entries only the rows near the
 * viewport of the browser body (the existing scroller) are mounted, absolutely placed inside a listbox sized to
 * the full content; below it the views render every entry as before.
 *
 * Self-written instead of a virtual-list package: the body already is the scroller (sticky header, marquee
 * auto-scroll, drop target, `height` prop), and the roving tab stop must stay mounted wherever it is; a list
 * component that owns its own scroll holder fits neither.
 *
 * - Rows have a uniform height (measured from a mounted item); the icon view windows whole grid rows.
 * - The focused item's row is always mounted, so arrows / End / typeahead can focus it (focus scrolls it in).
 * - `geometryRef` gives the marquee every item's box arithmetically, unmounted ones included.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

import type { ItemBox } from "./use-marquee";

/** Entry count above which the views window their items. */
export const FILE_WINDOW_THRESHOLD = 100;
/** Extra rows mounted above and below the viewport. */
export const FILE_WINDOW_OVERSCAN = 6;
/** Viewport assumed before the body has been laid out (first paint, hidden panels). */
const FALLBACK_VIEWPORT = 480;
/** Icon tile minimum width (`minmax(6.5rem, 1fr)` of the icon grid) in rem. */
const TILE_MIN_REM = 6.5;

export type WindowMode = "list" | "icons";

export type GeometryRef = RefObject<(() => ItemBox[]) | null>;

export interface WindowMetrics {
  scrollTop: number;
  viewport: number;
  /** Listbox top / left in body content coordinates (scroll included). */
  listTop: number;
  listLeft: number;
  /** Listbox inner width (padding included). */
  width: number;
  /** Measured item height; null until an item has been laid out. */
  itemHeight: number | null;
  /** Icon grid padding / gap and the tile minimum width, px. */
  pad: number;
  gap: number;
  tileMin: number;
}

export interface WindowLayout {
  columns: number;
  rows: number;
  itemHeight: number;
  /** Row pitch: item height plus the grid gap. */
  stride: number;
  pad: number;
  gap: number;
  columnWidth: number;
  /** Listbox height (padding included). */
  height: number;
}

const INITIAL_METRICS: WindowMetrics = { scrollTop: 0, viewport: 0, listTop: 0, listLeft: 0, width: 0, itemHeight: null, pad: 0, gap: 0, tileMin: 104 };

/** Fallback item heights before measuring: list row, compact two-line row, icon tile. */
export function fallbackItemHeight(mode: WindowMode, compact: boolean): number {
  if (mode === "icons") return 100;
  return compact ? 52 : 32;
}

export function windowLayout(metrics: WindowMetrics, count: number, mode: WindowMode, fallback: number): WindowLayout {
  const itemHeight = metrics.itemHeight ?? fallback;
  const pad = mode === "icons" ? metrics.pad : 0;
  const gap = mode === "icons" ? metrics.gap : 0;
  const inner = Math.max(0, metrics.width - 2 * pad);
  const columns = mode === "icons" ? Math.max(1, Math.floor((inner + gap) / (metrics.tileMin + gap))) : 1;
  const rows = Math.ceil(count / columns);
  const stride = itemHeight + gap;
  const columnWidth = columns > 0 ? (inner - (columns - 1) * gap) / columns : inner;
  const height = rows > 0 ? 2 * pad + rows * stride - gap : 0;
  return { columns, rows, itemHeight, stride, pad, gap, columnWidth, height };
}

/** Mounted row range [first, last] for the current scroll position, overscan included. */
export function visibleRows(metrics: WindowMetrics, layout: WindowLayout, overscan = FILE_WINDOW_OVERSCAN): { first: number; last: number } {
  if (layout.rows === 0) return { first: 0, last: -1 };
  const viewport = metrics.viewport > 0 ? metrics.viewport : FALLBACK_VIEWPORT;
  const offset = Math.max(0, metrics.scrollTop - metrics.listTop - layout.pad);
  const first = Math.min(layout.rows - 1, Math.max(0, Math.floor(offset / layout.stride) - overscan));
  const last = Math.min(layout.rows - 1, Math.ceil((offset + viewport) / layout.stride) + overscan);
  return { first, last };
}

/** Row indexes to mount, ascending: the window plus the row holding the roving tab stop. */
export function mountedRows(range: { first: number; last: number }, pinnedRow: number): number[] {
  const rows: number[] = [];
  if (pinnedRow >= 0 && pinnedRow < range.first) rows.push(pinnedRow);
  for (let row = range.first; row <= range.last; row += 1) rows.push(row);
  if (pinnedRow > range.last) rows.push(pinnedRow);
  return rows;
}

/** Every item's box in body content coordinates, for the marquee hit test. */
export function windowBoxes(keys: readonly string[], metrics: WindowMetrics, layout: WindowLayout): ItemBox[] {
  return keys.map((key, index) => {
    const row = Math.floor(index / layout.columns);
    const column = index % layout.columns;
    return {
      key,
      left: metrics.listLeft + layout.pad + column * (layout.columnWidth + layout.gap),
      top: metrics.listTop + layout.pad + row * layout.stride,
      width: layout.columnWidth,
      height: layout.itemHeight,
    };
  });
}

function px(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function readMetrics(body: HTMLElement, list: HTMLElement, mode: WindowMode): WindowMetrics {
  const bodyBox = body.getBoundingClientRect();
  const listBox = list.getBoundingClientRect();
  const item = list.querySelector<HTMLElement>("[data-file-key]");
  const style = mode === "icons" ? getComputedStyle(list) : null;
  const rem = mode === "icons" ? px(getComputedStyle(document.documentElement).fontSize) || 16 : 16;
  return {
    scrollTop: body.scrollTop,
    viewport: body.clientHeight,
    listTop: listBox.top - bodyBox.top + body.scrollTop,
    listLeft: listBox.left - bodyBox.left + body.scrollLeft,
    width: list.clientWidth,
    itemHeight: item && item.offsetHeight > 0 ? item.offsetHeight : null,
    pad: style ? px(style.paddingTop) : 0,
    gap: style ? px(style.rowGap) : 0,
    tileMin: TILE_MIN_REM * rem,
  };
}

function sameMetrics(a: WindowMetrics, b: WindowMetrics): boolean {
  return (Object.keys(a) as (keyof WindowMetrics)[]).every((key) => a[key] === b[key]);
}

function frame(callback: () => void): () => void {
  if (typeof requestAnimationFrame !== "function") {
    const id = window.setTimeout(callback, 16);
    return () => window.clearTimeout(id);
  }
  const id = requestAnimationFrame(callback);
  return () => cancelAnimationFrame(id);
}

/** The scroller: the body ref, or (on mount, before the parent's ref is attached) the nearest body element. */
function resolveBody(bodyRef: RefObject<HTMLElement | null>, list: HTMLElement | null): HTMLElement | null {
  return bodyRef.current ?? list?.closest<HTMLElement>("[data-part='file-body']") ?? null;
}

interface ObservedSlot {
  observer: ResizeObserver | null;
  item: Element | null;
}

function firstItem(list: HTMLElement | null): Element | null {
  return list?.querySelector("[data-file-key]") ?? null;
}

/**
 * Body scroll, body / listbox resize and one mounted item's resize (row height follows density tokens without a
 * re-render) → re-measure, coalesced to one read per animation frame.
 */
function useMeasureTriggers(active: boolean, bodyRef: RefObject<HTMLElement | null>, listRef: RefObject<HTMLElement | null>, measure: () => void): void {
  const slot = useRef<ObservedSlot>({ observer: null, item: null });
  useEffect(() => {
    const list = listRef.current;
    const body = resolveBody(bodyRef, list);
    if (!active || !body || !list) return;
    let cancel: (() => void) | null = null;
    const schedule = () => {
      if (cancel) return;
      cancel = frame(() => {
        cancel = null;
        measure();
      });
    };
    body.addEventListener("scroll", schedule, { passive: true });
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
    const item = firstItem(list);
    for (const target of [body, list, item]) if (target) observer?.observe(target);
    slot.current = { observer, item };
    schedule();
    return () => {
      body.removeEventListener("scroll", schedule);
      observer?.disconnect();
      slot.current = { observer: null, item: null };
      cancel?.();
    };
  }, [active, bodyRef, listRef, measure]);
  // The watched item may have scrolled out of the window: follow the first mounted one.
  useLayoutEffect(() => {
    const current = slot.current;
    const item = firstItem(listRef.current);
    if (!current.observer || item === current.item) return;
    if (current.item) current.observer.unobserve(current.item);
    if (item) current.observer.observe(item);
    current.item = item;
  });
}

export interface FileWindowOptions {
  active: boolean;
  mode: WindowMode;
  bodyRef: RefObject<HTMLElement | null>;
  listRef: RefObject<HTMLElement | null>;
}

/** Live body / listbox metrics while windowing is active. */
export function useWindowMetrics({ active, mode, bodyRef, listRef }: FileWindowOptions): WindowMetrics {
  const [metrics, setMetrics] = useState<WindowMetrics>(INITIAL_METRICS);
  const latest = useRef(metrics);
  const measure = useCallback(() => {
    const list = listRef.current;
    const body = resolveBody(bodyRef, list);
    if (!body || !list) return;
    const next = readMetrics(body, list, mode);
    if (sameMetrics(latest.current, next)) return;
    latest.current = next;
    setMetrics(next);
  }, [bodyRef, listRef, mode]);
  // Every commit: the first item may just have been laid out, or the header / notices moved the list.
  useLayoutEffect(() => {
    if (active) measure();
  });
  useMeasureTriggers(active, bodyRef, listRef, measure);
  return metrics;
}

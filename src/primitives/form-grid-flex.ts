"use client";

/**
 * 弹性跨度:声明了 `minSpan={1}` 的 2 列格子,只在「收成 1 列能把下一行唯一的字段提上来」时收窄。
 *
 * - 规则:下一行只有一个字段、且收窄本行的 k 个可收格子(k 取最小)后放得下它 → 收前 k 个(源码顺序);
 *   收窄后本行必须仍是原来那些格子再加上提上来的字段(收窄的格子不会跳进更上一行的空列),否则不收;
 *   下一行 ≥ 2 个字段、下一行是整行项、或没有下一行 → 不动。只收不放,格子照旧落在列线上、跨整列。
 * - `planFlexSpans` 是纯函数:按 CSS 稀疏(非 dense)行优先自动放置模拟分行;单列栅格什么也不做。
 * - `useFormGridFlex` 是布局副作用:栅格节点上一个 ResizeObserver + 一个 MutationObserver(子项增删;直接子项的
 *   `data-form-span` / `data-form-span-min` / `hidden` / `style` / `class`),在格子上写 / 删 `data-form-span-shrunk`;
 *   收窄类(`form-grid-frame.tsx` 的 `FORM_GRID_SHRINK_CLASS`)据此改成 1 列。不用 React 状态、不重渲染;
 *   挂载时在绘制前排好,打开即是终态,不闪;一页多个栅格的读写合批(`form-grid-batch.ts`)。观察的属性不含 `data-form-span-shrunk` 自己,不会循环。
 */

import { useLayoutEffect, type RefObject } from "react";

import { cancelRead, observeGridSize, readNextFrame, readSoon } from "./form-grid-batch";
import type { FormGridSpan } from "./form-grid-frame";

/** 规划输入:一个可见格子的声明跨度与可收到的最小跨度。 */
export interface FlexSpanCell {
  /** 声明的跨度;没声明跨度的宿主格子按计算样式读成列数(只参与分行,不会被收窄)。 */
  span: FormGridSpan | number;
  min?: 1;
}

/** 收窄标记:布局副作用写在格子上,收窄类据此生效;巡检读它。 */
export const FORM_SPAN_SHRUNK_ATTR = "data-form-span-shrunk";

/** 列数 `columns` 下格子实际占几列(整行 = 全部列;超过列数的夹到列数)。 */
function trackSpan(span: FlexSpanCell["span"], columns: number, shrunk: boolean): number {
  if (span === "full") return columns;
  return Math.min(shrunk ? 1 : span, columns);
}

interface Row {
  cells: number[];
  used: number;
}

/** 稀疏行优先自动放置:放不下就换行(没有显式起始列,所以游标只往前走)。 */
function simulateRows(cells: readonly FlexSpanCell[], columns: number, shrunk: ReadonlySet<number>): Row[] {
  const rows: Row[] = [];
  cells.forEach((cell, index) => {
    const width = trackSpan(cell.span, columns, shrunk.has(index));
    const row = rows[rows.length - 1];
    if (row && row.used + width <= columns) {
      row.cells.push(index);
      row.used += width;
    } else {
      rows.push({ cells: [index], used: width });
    }
  });
  return rows;
}

function isShrinkable(cell: FlexSpanCell, index: number, shrunk: ReadonlySet<number>): boolean {
  return cell.span === 2 && cell.min === 1 && !shrunk.has(index);
}

/** 第 `r` 行要收前几个可收格子才能放下下一行唯一的字段;不满足规则时 null。 */
function shrinkFor(rows: readonly Row[], r: number, cells: readonly FlexSpanCell[], columns: number, shrunk: ReadonlySet<number>): number[] | null {
  const next = rows[r + 1];
  if (!next || next.cells.length !== 1) return null;
  const lone = cells[next.cells[0]];
  if (lone.span === "full") return null;
  const candidates = rows[r].cells.filter((index) => isShrinkable(cells[index], index, shrunk));
  // 2 列格子收成 1 列,每个腾出 1 列。
  const need = trackSpan(lone.span, columns, false) - (columns - rows[r].used);
  if (need < 1 || need > candidates.length) return null;
  return candidates.slice(0, need);
}

/**
 * 要收窄成 1 列的格子下标(按 `cells` 顺序)。逐行看:本行有可收格子(`span` 2 + `min` 1)、下一行只有一个非整行格子、
 * 收前 k 个(k 最小)后本行放得下它 → 收,重新分行,从下一行接着看;否则不动。列数 < 2 时为空。
 */
export function planFlexSpans(cells: readonly FlexSpanCell[], columns: number): Set<number> {
  const shrunk = new Set<number>();
  if (columns < 2) return shrunk;
  let rows = simulateRows(cells, columns, shrunk);
  for (let r = 0; r < rows.length - 1; r += 1) {
    const picked = shrinkFor(rows, r, cells, columns, shrunk);
    if (!picked) continue;
    const trial = new Set([...shrunk, ...picked]);
    const next = simulateRows(cells, columns, trial);
    if (!pulledUp(next[r], [...rows[r].cells, ...rows[r + 1].cells])) continue;
    for (const index of picked) shrunk.add(index);
    rows = next;
  }
  return shrunk;
}

/** 收窄后第 `r` 行仍是原来那些格子、再加上被提上来的字段:收窄的格子没有跳进更上一行的空列。 */
function pulledUp(row: Row | undefined, expected: readonly number[]): boolean {
  return row !== undefined && row.cells.length === expected.length && expected.every((index) => row.cells.includes(index));
}

// ---------- DOM ----------

/** 解析后的 `grid-template-columns` 有几条轨道(浏览器给像素列表;方括号里的线名不算;`repeat(n, …)` 按 n 计)。读不出时 0。 */
export function trackCount(template: string): number {
  const text = template.replace(/\[[^\]]*\]/g, " ").trim();
  if (!text || text === "none") return 0;
  let count = 0;
  let depth = 0;
  let token = "";
  const flush = () => {
    const repeat = /^repeat\(\s*(\d+)\s*,/.exec(token);
    if (/^repeat\(\s*auto-(?:fill|fit)/.test(token)) count = Number.NaN;
    else if (token) count += repeat ? Number(repeat[1]) : 1;
    token = "";
  };
  for (const char of text) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (depth === 0 && /\s/.test(char)) flush();
    else token += char;
  }
  flush();
  return Number.isFinite(count) ? count : 0;
}

/** `span N` / `auto` → 跨几列(auto = 1);其余(线号、线名)null。 */
function autoSpanOf(value: string): number | null {
  if (value === "auto") return 1;
  const match = /^span\s+(\d+)$/.exec(value);
  return match ? Number(match[1]) : null;
}

/**
 * 没有 `data-form-span` 的直接子项按计算样式读跨度:`span N` / `auto` 照读,`1 / -1` 整行;
 * 读不出(测试环境没有样式表)按整行 —— 栅格的缺省类让这类子项整行。显式起始列 / 线名不是自动放置,返回 null。
 */
function computedSpan(style: CSSStyleDeclaration): FlexSpanCell["span"] | null {
  const start = style.gridColumnStart || "auto";
  const end = style.gridColumnEnd || "auto";
  if (!style.gridColumnStart && !style.gridColumnEnd) return "full";
  if (start === "1" && end === "-1") return "full";
  const a = autoSpanOf(start);
  const b = autoSpanOf(end);
  return a === null || b === null ? null : Math.max(a, b);
}

function declaredSpan(cell: HTMLElement, style: CSSStyleDeclaration): FlexSpanCell["span"] | null {
  const attr = cell.getAttribute("data-form-span");
  if (attr === "1") return 1;
  if (attr === "2") return 2;
  if (attr === "full") return "full";
  return computedSpan(style);
}

function isPlaced(cell: HTMLElement, style: CSSStyleDeclaration): boolean {
  if (cell.hidden || style.display === "none") return false;
  return style.position !== "absolute" && style.position !== "fixed";
}

/** 参与自动放置的直接子项(源码顺序)及其跨度;`placeable` false = 有显式定位的格子,不规划。 */
function readCells(body: HTMLElement, view: Window & typeof globalThis) {
  const cells: Element[] = [];
  const specs: FlexSpanCell[] = [];
  let placeable = true;
  for (const child of Array.from(body.children)) {
    if (!(child instanceof view.HTMLElement)) continue;
    const style = view.getComputedStyle(child);
    if (!isPlaced(child, style)) continue;
    const span = declaredSpan(child, style);
    placeable = placeable && span !== null;
    cells.push(child);
    specs.push({ span: span ?? "full", min: child.getAttribute("data-form-span-min") === "1" ? 1 : undefined });
  }
  return { cells, specs, placeable };
}

function writeShrunk(child: Element, shrink: boolean): void {
  if (shrink === child.hasAttribute(FORM_SPAN_SHRUNK_ATTR)) return;
  if (shrink) child.setAttribute(FORM_SPAN_SHRUNK_ATTR, "");
  else child.removeAttribute(FORM_SPAN_SHRUNK_ATTR);
}

/**
 * 读栅格节点并规划,返回写收窄标记的函数(只在变化时写)。没有声明下限的格子就没有可收的,不读排版,只撤掉残留标记;
 * 显式定位的格子打乱自动放置时整格不收(撤掉已有标记)。
 */
function readFlexSpans(body: HTMLElement, view: Window & typeof globalThis): () => void {
  const children = Array.from(body.children);
  if (!children.some((child) => child.getAttribute("data-form-span-min") === "1")) {
    return () => children.forEach((child) => writeShrunk(child, false));
  }
  const columns = trackCount(view.getComputedStyle(body).gridTemplateColumns);
  const { cells, specs, placeable } = readCells(body, view);
  const plan = placeable ? planFlexSpans(specs, columns) : new Set<number>();
  const shrunk = new Set(Array.from(plan, (index) => cells[index]));
  return () => children.forEach((child) => writeShrunk(child, shrunk.has(child)));
}

/** 直接子项上会改变分行的属性(不含收窄标记自己)。 */
const CELL_ATTRIBUTES = ["data-form-span", "data-form-span-min", "hidden", "style", "class"];

function observeCells(observer: MutationObserver, body: HTMLElement): void {
  for (const child of Array.from(body.children)) observer.observe(child, { attributes: true, attributeFilter: CELL_ATTRIBUTES });
}

/**
 * 栅格节点的弹性跨度副作用(FormGridFrame 用,FormGrid / FormLayout / FormSection 都有)。
 * 测量走 `form-grid-batch.ts` 合批:挂载与子项增删 / 属性变化在微任务里排(绘制前,打开即是终态),
 * 不再每次渲染都读计算样式(整表随输入重渲染时不强制同步布局);
 * 尺寸变化(ResizeObserver)合并到下一帧,避免在尺寸回调里改布局触发 ResizeObserver 循环告警。
 */
export function useFormGridFlex(ref: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const body = ref.current;
    const view = body?.ownerDocument.defaultView;
    if (!body || !view) return undefined;
    let width: number | null = null;
    const read = () => {
      width ??= body.clientWidth;
      return readFlexSpans(body, view);
    };
    readSoon("span", read);
    const mutations = typeof view.MutationObserver === "function"
      ? new view.MutationObserver((records, observer) => {
        if (records.some((record) => record.type === "childList")) observeCells(observer, body);
        if (records.some((record) => record.target === body || record.target.parentNode === body)) readSoon("span", read);
      })
      : null;
    if (mutations) {
      mutations.observe(body, { childList: true });
      observeCells(mutations, body);
    }
    const stopResize = observeGridSize(view, body, () => width, () => readNextFrame(view, "span", read));
    return () => {
      mutations?.disconnect();
      stopResize?.();
      cancelRead(view, "span", read);
    };
  }, [ref]);
}

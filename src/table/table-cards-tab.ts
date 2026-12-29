/**
 * 窗口渲染下的 Tab / Shift+Tab:下一个可 Tab 元素和当前焦点之间隔着占位块(没挂载的行)时,原生 Tab 会跳过那些行。
 * 这里找出那块占位,由列表分批挂上其中的行(每批 `SEEK_BATCH`,至多 `SEEK_LIMIT` 行),直到中间不再隔着占位,
 * 再把焦点交给下一个可 Tab 元素;到上限仍没找到就越过剩下的行(列表内的下一个,或列表前后的元素)。
 */

import { FOCUSABLE_SELECTOR } from "../primitives/focus-trap";
import { isSpacer, listChildren } from "./table-cards-window";

export const SEEK_BATCH = 20;
export const SEEK_LIMIT = 200;

export type TabDirection = 1 | -1;

/** 为 Tab 额外挂上的行区间 [from, to)。 */
export interface TabSeek {
  dir: TabDirection;
  from: number;
  to: number;
}

interface TabGap {
  /** 列表里按 Tab 方向的下一个可 Tab 元素。 */
  next: HTMLElement | null;
  /** 当前焦点与 `next`(没有就是列表尽头)之间最近的一块占位所收的行。 */
  gap: { from: number; to: number } | null;
}

function tabbablesIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.tabIndex >= 0 && el.closest("[hidden],[inert]") === null,
  );
}

/** `b` 在文档顺序里排在 `a` 之后。 */
function follows(a: Node, b: Node): boolean {
  return (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
}

function between(dir: TabDirection, active: HTMLElement, next: HTMLElement | null, spacer: HTMLElement): boolean {
  if (dir > 0) return follows(active, spacer) && (!next || follows(spacer, next));
  return follows(spacer, active) && (!next || follows(next, spacer));
}

function rangeOf(spacer: HTMLElement): { from: number; to: number } {
  return { from: Number(spacer.dataset.from), to: Number(spacer.dataset.to) };
}

/** 焦点不在列表的可 Tab 元素上时返回 `null`(不接管)。 */
export function tabGap(list: HTMLElement, active: HTMLElement, dir: TabDirection): TabGap | null {
  const items = tabbablesIn(list);
  const at = items.indexOf(active);
  if (at < 0) return null;
  const next = items[at + dir] ?? null;
  const spacers = listChildren(list).filter((el) => isSpacer(el) && between(dir, active, next, el));
  const spacer = dir > 0 ? spacers[0] : spacers[spacers.length - 1];
  return { next, gap: spacer ? rangeOf(spacer) : null };
}

/** 下一批要挂的行:紧挨焦点一侧取 `SEEK_BATCH` 行,与已挂的那批合并。 */
export function seekRange(gap: { from: number; to: number }, dir: TabDirection, previous: TabSeek | null): TabSeek {
  const from = dir > 0 ? gap.from : Math.max(gap.from, gap.to - SEEK_BATCH);
  const to = dir > 0 ? Math.min(gap.to, gap.from + SEEK_BATCH) : gap.to;
  if (!previous) return { dir, from, to };
  return { dir, from: Math.min(previous.from, from), to: Math.max(previous.to, to) };
}

export function seekRows(seek: TabSeek | null): number[] {
  if (!seek) return [];
  const rows: number[] = [];
  for (let index = seek.from; index < seek.to; index += 1) rows.push(index);
  return rows;
}

/** 列表之外按 Tab 方向最近的可 Tab 元素(焦点要离开列表时)。 */
export function tabbableOutside(list: HTMLElement, dir: TabDirection): HTMLElement | null {
  const outside = tabbablesIn(document.body).filter((el) => !list.contains(el) && !el.contains(list));
  if (dir > 0) return outside.find((el) => follows(list, el)) ?? null;
  return outside.filter((el) => follows(el, list)).pop() ?? null;
}

/** 挂上一批之后:还隔着占位且没到上限就再挂一批(返回新区间);否则返回要聚焦的元素(可能为 `null`)。 */
export function continueSeek(list: HTMLElement, active: Element | null, seek: TabSeek): { seek: TabSeek } | { focus: HTMLElement | null } {
  const state = active instanceof HTMLElement ? tabGap(list, active, seek.dir) : null;
  if (!state) return { focus: null };
  if (state.gap && seek.to - seek.from < SEEK_LIMIT) return { seek: seekRange(state.gap, seek.dir, seek) };
  return { focus: state.next ?? tabbableOutside(list, seek.dir) };
}

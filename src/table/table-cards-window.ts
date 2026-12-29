/**
 * 手机卡片长列表的窗口计算(纯 DOM 读数 + 数学,不依赖 React)。
 *
 * 卡片高度不一:挂载过的卡片按实测高度(上沿到下一张卡上沿,含间距与展开的子卡片)记在 `rowKey` 上,
 * 没挂载过的按已测均值估算;窗口外的行收成占位块,总滚动高度不变。滚动口是最近的滚动祖先
 * (`nearestScrollContainer`,AppShell 下是 `<main>`),没有就是视口。
 */

import type { CardRowKey } from "./table-cards-columns";

/** 一张卡都没测到时的估算高度(标题 + 两三行字段 + 间距)。 */
export const DEFAULT_CARD_HEIGHT = 120;
/** 量到滚动口之前先挂的行数;布局副作用里立即换成真实窗口,绘制前完成。 */
export const INITIAL_WINDOW_ROWS = 30;
/** 量不到滚动口高度时的兜底。 */
const FALLBACK_VIEWPORT = 800;

export const SPACER_PART = "cards-spacer";

export interface CardRange {
  start: number;
  end: number;
}

export type CardSegment = { kind: "row"; index: number } | { kind: "gap"; from: number; to: number; slot: number };

export interface CardViewport {
  /** 滚动口上沿在列表坐标里的位置。 */
  visible: number;
  /** 含上下各一屏预挂的范围。 */
  top: number;
  bottom: number;
}

export interface CardAnchor {
  key: string;
  /** 卡片上沿相对列表上沿的距离。 */
  offset: number;
}

/** 卡片 key 的字符串形态,与 `<li data-row-key>` 及 React key 同一口径。 */
export function cardKeyString<T extends object>(row: T, index: number, keys: Map<T, CardRowKey>): string {
  return String(keys.get(row) ?? index);
}

/** 每行的上沿(长度 n + 1,末项 = 总高):实测优先,其余按实测均值。 */
export function cardOffsets<T extends object>(
  rows: readonly T[],
  keys: Map<T, CardRowKey>,
  heights: ReadonlyMap<string, number>,
): number[] {
  const sizes = rows.map((row, index) => heights.get(cardKeyString(row, index, keys)));
  const known = sizes.filter((size): size is number => size !== undefined);
  const estimate = known.length > 0 ? known.reduce((sum, size) => sum + size, 0) / known.length : DEFAULT_CARD_HEIGHT;
  const offsets = [0];
  sizes.forEach((size, index) => offsets.push(offsets[index] + (size ?? estimate)));
  return offsets;
}

/** 上沿 ≤ y 的最后一行(二分)。 */
function indexAt(offsets: readonly number[], y: number): number {
  let low = 0;
  let high = offsets.length - 2;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (offsets[mid] <= y) low = mid;
    else high = mid - 1;
  }
  return Math.max(0, low);
}

export function rangeFor(offsets: readonly number[], view: CardViewport): CardRange {
  const count = offsets.length - 1;
  if (count <= 0) return { start: 0, end: 0 };
  const start = indexAt(offsets, view.top);
  const end = Math.min(count, Math.max(start + 1, indexAt(offsets, view.bottom) + 1));
  return { start, end };
}

export function sameRange(left: CardRange, right: CardRange): boolean {
  return left.start === right.start && left.end === right.end;
}

export function initialRange(count: number): CardRange {
  return { start: 0, end: Math.min(count, INITIAL_WINDOW_ROWS) };
}

/** 钉住的行:焦点所在行及其前后各一行 —— Tab / Shift+Tab 总能落到相邻卡片,不跨过占位块跳到远处的窗口。 */
export function pinnedAround(index: number | null, count: number): number[] {
  if (index === null) return [];
  return [index - 1, index, index + 1].filter((entry) => entry >= 0 && entry < count);
}

/** 窗口内的行 + 钉住的行,其余收成占位块。 */
export function windowSegments(count: number, range: CardRange, pinned: readonly number[]): CardSegment[] {
  const end = Math.min(range.end, count);
  const mounted = new Set<number>();
  for (let index = Math.min(range.start, end); index < end; index += 1) mounted.add(index);
  for (const index of pinned) if (index >= 0 && index < count) mounted.add(index);
  const segments: CardSegment[] = [];
  // 占位块按第几个编号(而不是在列表里的位置),换窗时同一块占位元素复用。
  let gaps = 0;
  let cursor = 0;
  for (const index of [...mounted].sort((left, right) => left - right)) {
    if (index > cursor) segments.push({ kind: "gap", from: cursor, to: index, slot: gaps++ });
    segments.push({ kind: "row", index });
    cursor = index + 1;
  }
  if (cursor < count) segments.push({ kind: "gap", from: cursor, to: count, slot: gaps });
  return segments;
}

/** 占位块高度:flex 间距本身还会再加一份,扣掉。 */
export function spacerHeight(offsets: readonly number[], segment: { from: number; to: number }, gap: number): number {
  return Math.max(0, offsets[segment.to] - offsets[segment.from] - gap);
}

export function isSpacer(el: HTMLElement): boolean {
  return el.dataset.part === SPACER_PART;
}

/** 顶层卡片根(`data-depth="0"`);子卡片容器、占位块都不算。 */
export function isTopCard(el: HTMLElement): boolean {
  return el.dataset.depth === "0" && el.dataset.rowKey !== undefined && !isSpacer(el);
}

export function listChildren(list: HTMLElement): HTMLElement[] {
  return Array.from(list.children).filter((child): child is HTMLElement => child instanceof HTMLElement);
}

/** 已挂载顶层卡片的占位高度:上沿到下一张卡(或占位块)的上沿;最后一张量到列表下沿再补一份间距。 */
export function measureCards(list: HTMLElement, gap: number): Map<string, number> {
  const out = new Map<string, number>();
  let previous: { key: string; top: number } | null = null;
  for (const el of listChildren(list)) {
    if (!isSpacer(el) && !isTopCard(el)) continue;
    const top = el.getBoundingClientRect().top;
    if (previous) out.set(previous.key, top - previous.top);
    previous = isTopCard(el) ? { key: el.dataset.rowKey ?? "", top } : null;
  }
  if (previous) out.set(previous.key, list.getBoundingClientRect().bottom - previous.top + gap);
  return out;
}

/** 合并实测高度;没有变化(< 0.5px,或量到 0 —— 未布局)时返回 `null`。 */
export function mergeHeights(previous: ReadonlyMap<string, number>, measured: Map<string, number>): Map<string, number> | null {
  let next: Map<string, number> | null = null;
  for (const [key, height] of measured) {
    const old = previous.get(key);
    if (height <= 0 || (old !== undefined && Math.abs(old - height) < 0.5)) continue;
    next ??= new Map(previous);
    next.set(key, height);
  }
  return next;
}

/** 只留当前行的实测高度:筛选、换页、换 `rowKey` 后旧 key 不再占内存;没有过期项时原样返回。 */
export function pruneHeights<T extends object>(
  previous: ReadonlyMap<string, number>,
  rows: readonly T[],
  keys: Map<T, CardRowKey>,
): ReadonlyMap<string, number> {
  if (previous.size === 0) return previous;
  const live = new Set(rows.map((row, index) => cardKeyString(row, index, keys)));
  const kept = [...previous].filter(([key]) => live.has(key));
  return kept.length === previous.size ? previous : new Map(kept);
}

/** 要观察尺寸的盒子:滚动口 + 每个已挂载的顶层分支(卡片、展开的子卡片容器;不含占位块)。与上次逐个相同时沿用旧数组。 */
export function observedBoxes(previous: readonly Element[], list: HTMLElement, container: HTMLElement | null): readonly Element[] {
  const next: Element[] = container ? [container] : [];
  for (const el of listChildren(list)) if (!isSpacer(el)) next.push(el);
  const same = next.length === previous.length && next.every((el, index) => el === previous[index]);
  return same ? previous : next;
}

export function viewportOf(list: HTMLElement, container: HTMLElement | null): CardViewport {
  const listTop = list.getBoundingClientRect().top;
  const frameTop = container ? container.getBoundingClientRect().top : 0;
  const height = (container ? container.clientHeight : window.innerHeight) || window.innerHeight || FALLBACK_VIEWPORT;
  const visible = frameTop - listTop;
  return { visible, top: visible - height, bottom: visible + height * 2 };
}

/** 滚动口里第一张(下沿越过上沿的)顶层卡片,作为补偿基准。 */
export function anchorOf(list: HTMLElement, visible: number): CardAnchor | null {
  const listTop = list.getBoundingClientRect().top;
  for (const el of listChildren(list)) {
    if (!isTopCard(el)) continue;
    const rect = el.getBoundingClientRect();
    if (rect.bottom - listTop > visible) return { key: el.dataset.rowKey ?? "", offset: rect.top - listTop };
  }
  return null;
}

/** 基准卡片相对列表上沿移动了多少(估算高度换成实测时);卡片已不在 DOM 里时为 0。 */
export function anchorShift(list: HTMLElement, anchor: CardAnchor): number {
  const el = listChildren(list).find((child) => isTopCard(child) && child.dataset.rowKey === anchor.key);
  if (!el) return 0;
  return el.getBoundingClientRect().top - list.getBoundingClientRect().top - anchor.offset;
}

export function scrollFrameBy(container: HTMLElement | null, delta: number): void {
  if (container) container.scrollTop += delta;
  else window.scrollBy(0, delta);
}

/** 焦点所在的顶层行:卡片根带 `data-row-key`,展开的子卡片容器带 `data-parent-key`。 */
export function focusedRowKey(list: HTMLElement, target: EventTarget | null): string | null {
  for (let node = target instanceof HTMLElement ? target : null; node && node !== list; node = node.parentElement) {
    if (node.parentElement === list) return node.dataset.rowKey ?? node.dataset.parentKey ?? null;
  }
  return null;
}

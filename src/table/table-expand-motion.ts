"use client";

/**
 * 表格与卡片树的无状态展开 / 收起动效(DataTable / ClientTable / DataTableShell / DensityTable / TableCards 共用)。
 * 由逻辑展开态驱动(`useTableExpandedKeys` + `TableExpandMotion`),仅在纯展开提交或已展开空分支懒加载出子行时
 * 用 Web Animations API 播过渡,结束后释放引用且不留内联样式。
 */
import type { ColumnsType, TableProps } from "antd/es/table";
import type { ExpandableConfig, SortOrder } from "antd/es/table/interface";
import { Component, createElement, useCallback, useLayoutEffect, useMemo, useRef, useState, type Key, type ReactNode, type RefObject } from "react";
import { useMotion, type MotionSpec } from "../motion-policy";
import { hasNestedRows } from "./data-table-expand";
import type { TableAntdProps } from "./data-table-shell";
import { filterRows, filterSnapshotOf, sortKeyOf, sortRows } from "./table-cards-columns";
import { leavesOf, pageRowsOf, type MergePager } from "./table-merge";
import type { TableSort } from "./table-query";

export interface TableExpandMotionProps {
  containerRef: RefObject<HTMLElement | null>;
  mode: "table" | "cards";
  expandedKeys: readonly Key[];
  rows: readonly unknown[];
  rowKey?: TableProps<object>["rowKey"];
  childrenColumnName?: string;
  hasDetail?: boolean;
  viewKey: string;
  disabled?: boolean;
  loading?: boolean;
  scrollY?: boolean;
  children: ReactNode;
}
interface BoundaryProps extends TableExpandMotionProps { spec: MotionSpec | null; }
interface LayoutDom { box: HTMLElement; rows: HTMLElement[]; }
interface PlaySnap { kind: "play"; boxHeight: number; rowTops: Map<HTMLElement, number>; }
type UpdateSnap = { kind: "cancel" } | PlaySnap;
interface ActiveBox { anim: Animation; target: number; timing: KeyframeAnimationOptions; replace: (next: Animation, target: number) => void; }
interface RowMove { el: HTMLElement; delta: number; rect: DOMRect; }
interface RowInsert { el: HTMLElement; rect: DOMRect; }

const MAX_FULL_ROWS = 60, MIN_DELTA_PX = 0.5, SCOPE = '[data-part="table-root"], [data-test-id$="-cards"]';
const ACTIVE_BOXES = new WeakMap<HTMLElement, ActiveBox>();
const EXPAND_OWNED = new WeakSet<HTMLElement>();

/** 消费本次提交中由展开动效接管的容器标记(供同提交的父级 `useFlipLayout` 调用)。 */
export function consumeExpandCommit(container: HTMLElement): boolean {
  if (!EXPAND_OWNED.has(container)) return false;
  EXPAND_OWNED.delete(container);
  return true;
}

function markExpandOwned(root: HTMLElement | null): void {
  if (!root) return;
  EXPAND_OWNED.add(root);
  queueMicrotask(() => EXPAND_OWNED.delete(root));
}

/** antd 的变更动作里会换掉当前视图的几种(翻页、排序、筛选):各表据此撤下进行中的展开动效。 */
export const isViewAction = (action: string): boolean => action === "paginate" || action === "sort" || action === "filter";

/** 受控列筛选快照串(复用 `filterSnapshotOf`),供各表格并入 `viewKey`。 */
export function filterViewKey<T>(columns: ColumnsType<T> | undefined): string {
  return columns?.length ? JSON.stringify(filterSnapshotOf(columns)) : "";
}

/** 与 rc-table 同一口径的行键解析(保留 bigint / number / string 原类型与 index)。 */
export function resolveRowKey<T>(rowKey: TableProps<T>["rowKey"], record: T, index: number): Key {
  return typeof rowKey === "function" ? rowKey(record, index) : ((record as Record<string, unknown>)[typeof rowKey === "string" ? rowKey : "key"] as Key);
}

/** 与 rc-table `findAllChildrenKeys` 同一前序深度优先顺序。 */
function collectExpandableKeys<T>(rows: readonly T[], rowKey: TableProps<T>["rowKey"], col: string): Key[] {
  const out: Key[] = [];
  const dig = (list: readonly T[]): void => {
    list.forEach((item, idx) => {
      out.push(resolveRowKey(rowKey, item, idx));
      const ch = item && typeof item === "object" ? (item as Record<string, unknown>)[col] : undefined;
      if (Array.isArray(ch) && ch.length > 0) dig(ch as readonly T[]);
    });
  };
  dig(rows);
  return out;
}

export interface TableExpandedKeysOptions<T> {
  antdProps?: TableAntdProps<T>;
  columns?: ColumnsType<T>;
  sort?: TableSort | null;
  pager?: MergePager | null;
  /** 已完成筛选 / 排序 / 分页的当前显示行(如 `TableCards` 的 `paged`)。 */
  initialRows?: readonly T[];
}

function initialFilterCols<T>(columns: ColumnsType<T>): ColumnsType<T> {
  return columns.map((col) => {
    const leaf = col as ColumnsType<T>[number] & { children?: ColumnsType<T>; onFilter?: unknown; filteredValue?: unknown; defaultFilteredValue?: unknown };
    if (leaf.children?.length) return { ...leaf, children: initialFilterCols(leaf.children) } as ColumnsType<T>[number];
    if (leaf.onFilter && leaf.filteredValue === undefined && Array.isArray(leaf.defaultFilteredValue) && leaf.defaultFilteredValue.length > 0) {
      return { ...leaf, filteredValue: leaf.defaultFilteredValue } as ColumnsType<T>[number];
    }
    return col;
  });
}

function sortFromOrder(key: string, order: SortOrder | undefined): TableSort | null {
  if (order === "ascend") return { key, order: "asc" };
  return order === "descend" ? { key, order: "desc" } : null;
}

function initialColumnSort<T>(columns: ColumnsType<T>): TableSort | null {
  const sortable = leavesOf(columns).filter((leaf) => Boolean(leaf.sorter));
  const controlled = sortable.some((leaf) => leaf.sortOrder !== undefined);
  const match = controlled ? sortable.find((leaf) => leaf.sortOrder) : sortable.find((leaf) => leaf.defaultSortOrder);
  return match ? sortFromOrder(sortKeyOf(match), (controlled ? match.sortOrder : match.defaultSortOrder) ?? undefined) : null;
}

function filterTree<T>(rows: readonly T[], columns: ColumnsType<T>, col: string): readonly T[] {
  const kept = filterRows(rows, columns);
  if (kept === rows) return rows;
  return kept.map((item) => {
    const ch = item && typeof item === "object" ? (item as Record<string, unknown>)[col] : undefined;
    return Array.isArray(ch) ? { ...item, [col]: filterTree(ch as readonly T[], columns, col) } : item;
  });
}

function sortTree<T>(rows: readonly T[], columns: ColumnsType<T>, sort: TableSort | null, col: string): readonly T[] {
  if (!sort) return rows;
  const sorted = sortRows(rows, columns, sort);
  if (sorted === rows) return rows;
  return sorted.map((item) => {
    const ch = item && typeof item === "object" ? (item as Record<string, unknown>)[col] : undefined;
    return Array.isArray(ch) ? { ...item, [col]: sortTree(ch as readonly T[], columns, sort, col) } : item;
  });
}

function initialDisplayedRows<T>(rows: readonly T[], col: string, options: TableExpandedKeysOptions<T> | undefined): readonly T[] {
  if (!options) return rows;
  if (options.initialRows) return options.initialRows;
  const cols = options.columns;
  const sort = options.sort !== undefined ? options.sort : cols ? initialColumnSort(cols) : null;
  const ordered = cols?.length ? sortTree(filterTree(rows, initialFilterCols(cols), col), cols, sort, col) : rows;
  return options.pager ? pageRowsOf(ordered, options.pager) : ordered;
}

function pickExpand<T, K extends keyof ExpandableConfig<T> & keyof TableAntdProps<T>>(
  expandable: ExpandableConfig<T> | undefined,
  legacy: TableAntdProps<T> | undefined,
  key: K,
): ExpandableConfig<T>[K] | TableAntdProps<T>[K] {
  return expandable && key in expandable ? expandable[key] : legacy?.[key];
}

function resolveExpandSource<T>(expandable: ExpandableConfig<T> | undefined, legacy: TableAntdProps<T> | undefined) {
  return {
    controlledKeys: pickExpand(expandable, legacy, "expandedRowKeys"),
    hostChange: pickExpand(expandable, legacy, "onExpandedRowsChange"),
    defaultKeys: pickExpand(expandable, legacy, "defaultExpandedRowKeys"),
    defaultAll: pickExpand(expandable, legacy, "defaultExpandAllRows"),
    childrenColumnName: pickExpand(expandable, legacy, "childrenColumnName"),
    hasDetail: Boolean(pickExpand(expandable, legacy, "expandedRowRender")),
  };
}

function initialExpandedKeys<T>(
  source: ReturnType<typeof resolveExpandSource<T>>,
  rows: readonly T[] | undefined,
  rowKey: TableProps<T>["rowKey"],
  options: TableExpandedKeysOptions<T> | undefined,
): readonly Key[] {
  if (source.defaultKeys) return [...source.defaultKeys];
  if (!source.defaultAll || !rows?.length) return [];
  const col = source.childrenColumnName ?? "children";
  return collectExpandableKeys(initialDisplayedRows(rows, col, options), rowKey, col);
}

/** 在桌面 / 卡片分支之上统一持有逻辑展开键:受控(含 `antdProps.expandedRowKeys`)原样透传,非受控由此托管并以受控形式交给下游。 */
export function useTableExpandedKeys<T>(
  expandable: ExpandableConfig<T> | undefined,
  rows: readonly T[] | undefined,
  rowKey: TableProps<T>["rowKey"],
  options?: TableExpandedKeysOptions<T>,
) {
  const source = resolveExpandSource(expandable, options?.antdProps);
  const controlled = source.controlledKeys !== undefined;
  const [own, setOwn] = useState<readonly Key[]>(() => initialExpandedKeys(source, rows, rowKey, options));
  const hostChangeRef = useRef(source.hostChange);
  useLayoutEffect(() => { hostChangeRef.current = source.hostChange; });
  const onExpandedRowsChange = useCallback((next: readonly Key[]) => { setOwn(next); hostChangeRef.current?.(next as Key[]); }, []);
  const nested = hasNestedRows(rows ?? [], source.childrenColumnName);
  const outExpandable = useMemo(() => {
    if (controlled || (!expandable && !nested && !source.hasDetail)) return expandable;
    return { ...expandable, expandedRowKeys: own, onExpandedRowsChange, defaultExpandedRowKeys: undefined, defaultExpandAllRows: undefined };
  }, [controlled, expandable, nested, source.hasDetail, own, onExpandedRowsChange]);
  return { expandable: outExpandable, expandedKeys: controlled ? source.controlledKeys! : own, childrenColumnName: source.childrenColumnName, hasDetail: source.hasDetail };
}

const directChild = (parent: Element | null, match: (el: HTMLElement) => boolean): HTMLElement | null => {
  if (!parent) return null;
  for (const child of parent.children) if (child instanceof HTMLElement && match(child)) return child;
  return null;
};
const isVisibleRow = (tr: Element): tr is HTMLElement =>
  tr instanceof HTMLElement && tr.tagName === "TR" && !tr.classList.contains("ant-table-measure-row") && !tr.classList.contains("ant-table-placeholder") && tr.style.display !== "none";
const collectRows = (section: HTMLElement | null, rows: HTMLElement[]): void => {
  if (section) for (const child of section.children) if (isVisibleRow(child)) rows.push(child);
};
const readCardsDom = (root: HTMLElement): LayoutDom | null => {
  const box = root.querySelector<HTMLElement>('[data-part="cards-body"] ul');
  if (!box || box.closest(SCOPE) !== root || box.dataset.windowed === "true") return null;
  const rows: HTMLElement[] = [];
  for (const el of box.querySelectorAll<HTMLElement>('li[data-row-key], li[data-part="card-children"]')) {
    if (el.closest(SCOPE) === root && !(el.dataset.part === "card-children" && directChild(el, (c) => c.tagName === "UL"))) rows.push(el);
  }
  return { box, rows };
};
const readTableDom = (root: HTMLElement): LayoutDom | null => {
  const container = root.querySelector<HTMLElement>(".ant-table-container");
  if (!container || container.closest(SCOPE) !== root) return null;
  const box = directChild(container, (el) => el.classList.contains("ant-table-content")) ?? directChild(container, (el) => el.classList.contains("ant-table-body"));
  const table = directChild(box, (el) => el.tagName === "TABLE");
  const tbody = directChild(table, (el) => el.tagName === "TBODY");
  if (!box || !tbody) return null;
  const rows: HTMLElement[] = [];
  collectRows(tbody, rows);
  collectRows(directChild(table, (el) => el.tagName === "TFOOT"), rows);
  return { box, rows };
};
const readDom = (root: HTMLElement, mode: "table" | "cards"): LayoutDom | null => (mode === "cards" ? readCardsDom(root) : readTableDom(root));
const sameList = <T,>(a: readonly T[], b: readonly T[]): boolean => a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
const hasKey = (keys: readonly Key[], target: Key): boolean => keys.some((k) => Object.is(k, target));
const sameRowSet = (prev: ReadonlyMap<HTMLElement, number>, rows: readonly HTMLElement[]): boolean => prev.size === rows.length && rows.every((r) => prev.has(r));
const isPrinting = (): boolean => typeof window !== "undefined" && Boolean(window.matchMedia?.("print")?.matches);
const boxHeightOf = (box: HTMLElement, rect: DOMRect): number => { const n = Number.parseFloat(getComputedStyle(box).height); return Number.isFinite(n) && n > 0 ? n : rect.height; };
const topKeysOf = (rows: readonly unknown[], rowKey: TableProps<object>["rowKey"]): Key[] => rows.map((row, idx) => resolveRowKey(rowKey, row as object, idx));
const inRange = (top: number, bottom: number, lo: number, hi: number): boolean => bottom >= lo && top <= hi;
const viewBounds = (boxRect: DOMRect, scrollY: boolean): readonly [number, number] => { const h = typeof window === "undefined" ? 0 : window.innerHeight; return scrollY ? [Math.max(0, boxRect.top), Math.min(h, boxRect.bottom)] : [0, h]; };
const startAnim = (el: HTMLElement, frames: Keyframe[], timing: KeyframeAnimationOptions, out: Animation[]): Animation | null => { if (typeof el.animate !== "function") return null; const anim = el.animate(frames, timing); out.push(anim); return anim; };
const motionOff = (p: BoundaryProps): boolean => Boolean(p.disabled || p.loading || !p.spec || p.spec.duration <= 0 || !p.containerRef.current) || isPrinting();
const viewChanged = (prev: BoundaryProps, curr: BoundaryProps): boolean => prev.viewKey !== curr.viewKey || prev.mode !== curr.mode || !sameList(topKeysOf(prev.rows, prev.rowKey), topKeysOf(curr.rows, curr.rowKey));

function branchChildCount(rows: readonly unknown[], target: Key, rowKey: TableProps<object>["rowKey"], col: string): number {
  const stack: Array<readonly unknown[]> = [rows];
  while (stack.length > 0) {
    const list = stack.pop()!;
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (!item || typeof item !== "object") continue;
      const ch = (item as Record<string, unknown>)[col];
      if (Object.is(resolveRowKey(rowKey, item as object, i), target)) return Array.isArray(ch) ? ch.length : 0;
      if (Array.isArray(ch) && ch.length > 0) stack.push(ch);
    }
  }
  return -1;
}
function captureDom(dom: LayoutDom, scrollY: boolean): Omit<PlaySnap, "kind"> {
  const boxRect = dom.box.getBoundingClientRect();
  const scrollTop = scrollY ? dom.box.scrollTop : 0;
  const rowTops = new Map<HTMLElement, number>();
  for (const row of dom.rows) rowTops.set(row, row.getBoundingClientRect().top - boxRect.top + scrollTop);
  return { boxHeight: boxHeightOf(dom.box, boxRect), rowTops };
}
function measureChanges(dom: LayoutDom, snap: PlaySnap, scrollY: boolean) {
  const boxRect = dom.box.getBoundingClientRect();
  const scrollTop = scrollY ? dom.box.scrollTop : 0;
  const moving: RowMove[] = [];
  const inserted: RowInsert[] = [];
  for (const row of dom.rows) {
    const rect = row.getBoundingClientRect();
    const oldTop = snap.rowTops.get(row);
    if (oldTop === undefined) inserted.push({ el: row, rect });
    else if (Math.abs(rect.top - boxRect.top + scrollTop - oldTop) >= MIN_DELTA_PX) moving.push({ el: row, delta: rect.top - boxRect.top + scrollTop - oldTop, rect });
  }
  return { boxRect, newHeight: boxHeightOf(dom.box, boxRect), moving, inserted };
}
function filterBulk(moving: RowMove[], inserted: RowInsert[], boxRect: DOMRect, scrollY: boolean) {
  if (moving.length + inserted.length <= MAX_FULL_ROWS) return { moving, inserted };
  const [lo, hi] = viewBounds(boxRect, scrollY);
  return {
    moving: moving.filter((x) => inRange(x.rect.top, x.rect.bottom, lo, hi) || inRange(x.rect.top - x.delta, x.rect.bottom - x.delta, lo, hi)),
    inserted: inserted.filter((x) => inRange(x.rect.top, x.rect.bottom, lo, hi)),
  };
}
function retargetAncestors(box: HTMLElement, deltaHeight: number): void {
  if (Math.abs(deltaHeight) < MIN_DELTA_PX) return;
  for (let el = box.parentElement; el; el = el.parentElement) {
    const active = ACTIVE_BOXES.get(el);
    if (!active || typeof el.animate !== "function") continue;
    const cur = boxHeightOf(el, el.getBoundingClientRect());
    const nextTarget = Math.max(0, active.target + deltaHeight);
    active.anim.cancel();
    active.replace(el.animate([{ height: `${cur}px`, overflowY: "clip" }, { height: `${nextTarget}px`, overflowY: "clip" }], active.timing), nextTarget);
  }
}
function recordEmptyOpened(lazyKeys: Set<Key>, prev: BoundaryProps, curr: BoundaryProps, col: string): void {
  if (curr.hasDetail) return;
  for (const k of curr.expandedKeys) if (!hasKey(prev.expandedKeys, k) && branchChildCount(curr.rows, k, curr.rowKey, col) === 0) lazyKeys.add(k);
}

class ExpandMotionBoundary extends Component<BoundaryProps, Record<string, never>, UpdateSnap | null> {
  private running: Animation[] = [];
  private activeBox: HTMLElement | null = null;
  private lazyKeys = new Set<Key>();
  private win: Window | null = null;
  private handlePrint = () => this.cancelRunning();

  componentDidMount(): void { this.win = this.props.containerRef.current?.ownerDocument.defaultView ?? (typeof window === "undefined" ? null : window); this.win?.addEventListener("beforeprint", this.handlePrint); }
  componentWillUnmount(): void { this.win?.removeEventListener("beforeprint", this.handlePrint); this.win = null; this.lazyKeys.clear(); this.cancelRunning(); }
  private cancelRunning(): void { if (this.activeBox) { ACTIVE_BOXES.delete(this.activeBox); this.activeBox = null; } for (const anim of this.running) anim.cancel(); this.running = []; }
  private releaseBatch(batch: Animation[]): void { if (this.running === batch) { if (this.activeBox) { ACTIVE_BOXES.delete(this.activeBox); this.activeBox = null; } this.running = []; } }
  private updateLazy(prev: BoundaryProps, curr: BoundaryProps, keysChanged: boolean): boolean {
    const col = curr.childrenColumnName ?? "children";
    for (const k of [...this.lazyKeys]) if (!hasKey(curr.expandedKeys, k)) this.lazyKeys.delete(k);
    if (keysChanged) { recordEmptyOpened(this.lazyKeys, prev, curr, col); return false; }
    let ready = false;
    for (const k of [...this.lazyKeys]) if (branchChildCount(curr.rows, k, curr.rowKey, col) > 0) { this.lazyKeys.delete(k); ready = true; }
    return ready;
  }
  getSnapshotBeforeUpdate(prev: BoundaryProps): UpdateSnap | null {
    const curr = this.props;
    if (motionOff(curr) || viewChanged(prev, curr)) { this.lazyKeys.clear(); return this.running.length > 0 ? { kind: "cancel" } : null; }
    const keysChanged = !sameList(prev.expandedKeys, curr.expandedKeys);
    const lazyReady = this.updateLazy(prev, curr, keysChanged);
    if (!keysChanged && !lazyReady) return prev.rows !== curr.rows && this.running.length > 0 ? { kind: "cancel" } : null;
    const dom = readDom(curr.containerRef.current!, curr.mode);
    return dom ? { kind: "play", ...captureDom(dom, Boolean(curr.scrollY)) } : null;
  }
  componentDidUpdate(_prev: BoundaryProps, _state: Record<string, never>, snap: UpdateSnap | null): void {
    if (!snap) return;
    if (snap.kind === "cancel") { this.cancelRunning(); return; }
    const { containerRef, mode, spec } = this.props;
    const dom = containerRef.current ? readDom(containerRef.current, mode) : null;
    if (!dom || !spec || sameRowSet(snap.rowTops, dom.rows)) return;
    const prevTarget = ACTIVE_BOXES.get(dom.box)?.target ?? snap.boxHeight;
    this.cancelRunning();
    markExpandOwned(containerRef.current);
    this.play(dom, snap, prevTarget);
  }
  private play(dom: LayoutDom, snap: PlaySnap, prevTarget: number): void {
    const { spec, scrollY = false } = this.props;
    const { boxRect, newHeight, moving, inserted } = measureChanges(dom, snap, scrollY);
    const visible = filterBulk(moving, inserted, boxRect, scrollY);
    const timing: KeyframeAnimationOptions = { duration: Math.round(spec!.duration * 1000), easing: `cubic-bezier(${spec!.ease.join(",")})` };
    const batch: Animation[] = [];
    for (const m of visible.moving) startAnim(m.el, [{ transform: `translateY(${-m.delta}px)` }, { transform: "translateY(0px)" }], timing, batch);
    for (const i of visible.inserted) startAnim(i.el, [{ opacity: 0 }, { opacity: 1 }], timing, batch);
    if (!scrollY) {
      if (Math.abs(newHeight - snap.boxHeight) >= MIN_DELTA_PX) {
        const boxAnim = startAnim(dom.box, [{ height: `${snap.boxHeight}px`, overflowY: "clip" }, { height: `${newHeight}px`, overflowY: "clip" }], timing, batch);
        if (boxAnim) this.trackBox(dom.box, boxAnim, newHeight, timing, batch);
      }
      retargetAncestors(dom.box, newHeight - prevTarget);
    }
    this.running = batch;
    const last = batch[batch.length - 1];
    if (last) last.onfinish = () => this.releaseBatch(batch);
  }
  private trackBox(box: HTMLElement, anim: Animation, target: number, timing: KeyframeAnimationOptions, batch: Animation[]): void {
    this.activeBox = box;
    const register = (cur: Animation, curTarget: number) => {
      ACTIVE_BOXES.set(box, { anim: cur, target: curTarget, timing, replace: (next, nextTarget) => { const idx = batch.indexOf(cur); if (idx >= 0) batch[idx] = next; else batch.push(next); next.onfinish = () => this.releaseBatch(batch); register(next, nextTarget); } });
    };
    register(anim, target);
  }
  render(): ReactNode { return this.props.children; }
}

export function TableExpandMotion(props: TableExpandMotionProps): ReactNode {
  return createElement(ExpandMotionBoundary, { ...props, spec: useMotion("navigation") }, props.children);
}

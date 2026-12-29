"use client";

/**
 * 卡片流的那张 `<ul>`。`windowed`(顶层行数 > `AUTO_VIRTUAL_ROWS` 且没有行拖拽排序)时只挂滚动口上下各一屏的卡片,
 * 其余收成占位块;否则逐行全挂,DOM 与普通列表一致。两种形态共用同一个 `<ul>` 与按 `rowKey` 键控的 `<li>`,
 * 行数跨过阈值时列表不重挂、焦点不丢。
 *
 * - 滚动口是最近的滚动祖先(没有就是视口),不另建定高滚动盒;滚动口与每个已挂分支的尺寸都被观察:
 *   换了布局(挂载时被隐藏的祖先显示出来、分栏拉宽)就重找滚动口、重算窗口;
 * - 卡片按 `rowKey` 记实测高度(只留当前行),没挂载过的按均值估算;估算换成实测时按滚动口里第一张卡补偿滚动位置;
 * - 焦点所在行及其前后各一行始终挂着,焦点不丢;Tab / Shift+Tab 要跨过占位块时先分批挂上其中的行,
 *   焦点落到下一个可 Tab 的控件(见 table-cards-tab.ts);
 * - 打印(beforeprint / `print` 媒体)时整表挂出;
 * - 不用 `content-visibility: auto`(见 `CardsBody`)。
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";

import { nearestScrollContainer } from "../primitives/scroll-container";
import { useElementSizeVersion } from "../primitives/use-element-size";
import type { CardRowKey } from "./table-cards-columns";
import { continueSeek, seekRange, seekRows, tabGap, type TabSeek } from "./table-cards-tab";
import {
  SPACER_PART,
  anchorOf,
  anchorShift,
  cardKeyString,
  cardOffsets,
  focusedRowKey,
  initialRange,
  measureCards,
  mergeHeights,
  observedBoxes,
  pinnedAround,
  pruneHeights,
  rangeFor,
  sameRange,
  scrollFrameBy,
  spacerHeight,
  viewportOf,
  windowSegments,
  type CardAnchor,
  type CardRange,
  type CardSegment,
} from "./table-cards-window";

export interface CardsListProps<T extends object> {
  rows: readonly T[];
  keys: Map<T, CardRowKey>;
  /** 一个顶层行(卡片 + 展开的子卡片),自带 React key。 */
  renderRow: (record: T, index: number) => ReactNode;
  /** 窗口渲染;`false` = 逐行全挂。 */
  windowed: boolean;
}

/** 列表内不让浏览器自选滚动锚点:补偿由这里做,两边都补会补两次。 */
const LIST_STYLE = { overflowAnchor: "none" } as const;
const NO_BOXES: readonly Element[] = [];

export function CardsList<T extends object>({ rows, keys, renderRow, windowed }: CardsListProps<T>) {
  const [list, setList] = useState<HTMLUListElement | null>(null);
  const printing = usePrinting(windowed);
  const active = windowed && !printing;
  const focus = useFocusPin(active);
  const tab = useTabSeek(list, active);
  const pinned = useMemo(
    () => (active ? [...pinnedAround(pinnedIndex(rows, keys, focus.key), rows.length), ...seekRows(tab.seek)] : []),
    [active, rows, keys, focus.key, tab.seek],
  );
  const { range, offsets, gap } = useCardWindow({ list, rows, keys, active, pinned });
  const segments = active ? windowSegments(rows.length, range, pinned) : null;
  return (
    <ul
      ref={setList}
      className="m-0 flex list-none flex-col gap-2 p-0"
      style={active ? LIST_STYLE : undefined}
      data-windowed={active ? "true" : undefined}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      onKeyDown={tab.onKeyDown}
    >
      {segments ? segments.map((segment) => renderSegment({ segment, rows, renderRow, offsets, gap })) : rows.map(renderRow)}
    </ul>
  );
}

function isPlainTab(event: KeyboardEvent<HTMLElement>): boolean {
  return event.key === "Tab" && !event.altKey && !event.ctrlKey && !event.metaKey;
}

/** Tab / Shift+Tab 跨占位块:按下时接管,挂上一批后在布局副作用里继续找,找到即聚焦并收起这批行。 */
function useTabSeek(list: HTMLUListElement | null, active: boolean) {
  const [seek, setSeek] = useState<TabSeek | null>(null);
  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLUListElement>) => {
      if (!active || !isPlainTab(event)) return;
      const target = document.activeElement;
      const dir = event.shiftKey ? -1 : 1;
      const state = target instanceof HTMLElement ? tabGap(event.currentTarget, target, dir) : null;
      if (!state?.gap) return;
      event.preventDefault();
      setSeek(seekRange(state.gap, dir, null));
    },
    [active],
  );
  useLayoutEffect(() => {
    if (!seek || !list) return;
    const step = continueSeek(list, document.activeElement, seek);
    if ("seek" in step) {
      setSeek(step.seek);
      return;
    }
    setSeek(null);
    step.focus?.focus();
  }, [seek, list]);
  return { seek, onKeyDown };
}

interface SegmentInput<T extends object> {
  segment: CardSegment;
  rows: readonly T[];
  renderRow: (record: T, index: number) => ReactNode;
  offsets: readonly number[];
  gap: number;
}

function renderSegment<T extends object>({ segment, rows, renderRow, offsets, gap }: SegmentInput<T>): ReactNode {
  if (segment.kind === "row") return renderRow(rows[segment.index], segment.index);
  return (
    <li
      key={`__cards-gap-${segment.slot}`}
      aria-hidden="true"
      className="m-0 list-none p-0"
      style={{ height: spacerHeight(offsets, segment, gap) }}
      data-part={SPACER_PART}
      data-from={segment.from}
      data-to={segment.to}
    />
  );
}

function pinnedIndex<T extends object>(rows: readonly T[], keys: Map<T, CardRowKey>, key: string | null): number | null {
  if (key === null) return null;
  const index = rows.findIndex((row, rowIndex) => cardKeyString(row, rowIndex, keys) === key);
  return index < 0 ? null : index;
}

/**
 * 焦点所在的顶层行 key;焦点离开整个列表才放开。始终记在 ref 里(跨过阈值进入窗口渲染的那一帧就钉住它),
 * 只在窗口渲染时为它重渲染 —— 逐行全挂时移动焦点不重画列表。
 */
function useFocusPin(active: boolean) {
  const keyRef = useRef<string | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;
  const [, setTick] = useState(0);
  const set = useCallback((next: string | null) => {
    if (keyRef.current === next) return;
    keyRef.current = next;
    if (activeRef.current) setTick((tick) => tick + 1);
  }, []);
  const onFocus = useCallback((event: FocusEvent<HTMLUListElement>) => set(focusedRowKey(event.currentTarget, event.target)), [set]);
  const onBlur = useCallback(
    (event: FocusEvent<HTMLUListElement>) => {
      const next = event.relatedTarget;
      if (!(next instanceof Node) || !event.currentTarget.contains(next)) set(null);
    },
    [set],
  );
  return { key: keyRef.current, onFocus, onBlur };
}

function printMedia(): MediaQueryList | null {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia("print") : null;
}

/** 正在打印:beforeprint 里同步提交,浏览器排版打印页之前全部卡片已挂上。 */
function usePrinting(enabled: boolean): boolean {
  const [printing, setPrinting] = useState(() => printMedia()?.matches === true);
  useEffect(() => {
    if (!enabled) return undefined;
    const set = (next: boolean) => () => flushSync(() => setPrinting(next));
    const before = set(true);
    const after = set(false);
    const media = printMedia();
    const onMedia = (event: MediaQueryListEvent) => set(event.matches)();
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    media?.addEventListener?.("change", onMedia);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
      media?.removeEventListener?.("change", onMedia);
    };
  }, [enabled]);
  return printing;
}

interface WindowInput<T extends object> {
  list: HTMLUListElement | null;
  rows: readonly T[];
  keys: Map<T, CardRowKey>;
  /** 窗口渲染中(不打印);否则不测量、不订阅。 */
  active: boolean;
  pinned: readonly number[];
}

/** 补偿基准;只对记下它时的那一份行 → key 映射有效(排序、筛选、换 `rowKey` 后不补)。 */
type AnchorState = CardAnchor & { keys: unknown };

function useCardWindow<T extends object>({ list, rows, keys, active, pinned }: WindowInput<T>) {
  const [heights, setHeights] = useState<ReadonlyMap<string, number>>(() => new Map());
  const [range, setRange] = useState<CardRange>(() => initialRange(rows.length));
  const [gap, setGap] = useState(0);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const [boxes, setBoxes] = useState<readonly Element[]>(NO_BOXES);
  const anchorRef = useRef<AnchorState | null>(null);
  const offsets = useMemo(() => cardOffsets(rows, keys, heights), [rows, keys, heights]);
  // 滚动口或任一已挂分支换了尺寸(逐个比较,两张卡一增一减也算)。
  const layoutVersion = useElementSizeVersion(boxes, { enabled: active, box: "border" });

  const recordAnchor = useCallback(() => {
    if (!list) return null;
    const view = viewportOf(list, container);
    const anchor = anchorOf(list, view.visible);
    anchorRef.current = anchor ? { ...anchor, keys } : null;
    return view;
  }, [list, container, keys]);

  const update = useCallback(() => {
    const view = active ? recordAnchor() : null;
    if (!view) return;
    const next = rangeFor(offsets, view);
    setRange((previous) => (sameRange(previous, next) ? previous : next));
  }, [active, recordAnchor, offsets]);

  // 滚动口与间距:布局一变就重找(挂载时被隐藏、之后才可滚动的祖先)。
  useLayoutEffect(() => {
    if (!list || !active) return;
    setContainer(nearestScrollContainer(list));
    setGap(Number.parseFloat(window.getComputedStyle(list).rowGap) || 0);
  }, [list, active, layoutVersion]);

  useScrollEvents({ list, container, active, update, setContainer });

  // 两种形态都修剪:窗口渲染换成不超过阈值的新数据时,旧高度也不留。
  useLayoutEffect(() => {
    setHeights((previous) => pruneHeights(previous, rows, keys));
  }, [rows, keys]);

  // 每次换窗 / 换高度 / 换布局后:先按基准卡片补偿滚动位置,再测已挂的卡片、更新观察对象,最后重记基准。
  useLayoutEffect(() => {
    if (!list || !active) return;
    compensate(list, anchorRef.current, keys, container);
    const measured = measureCards(list, gap);
    setHeights((previous) => mergeHeights(previous, measured) ?? previous);
    setBoxes((previous) => observedBoxes(previous, list, container));
    recordAnchor();
  }, [list, active, range, pinned, offsets, keys, gap, container, layoutVersion, recordAnchor]);

  // 卡片高度没变、只是滚动口变了尺寸时也要重算窗口。
  useLayoutEffect(() => update(), [update, layoutVersion]);

  return { range, offsets, gap };
}

function compensate(list: HTMLElement, anchor: AnchorState | null, keys: unknown, container: HTMLElement | null): void {
  if (!anchor || anchor.keys !== keys) return;
  const shift = anchorShift(list, anchor);
  if (Math.abs(shift) >= 1) scrollFrameBy(container, shift);
}

interface ScrollEventsInput {
  list: HTMLElement | null;
  container: HTMLElement | null;
  active: boolean;
  update: () => void;
  setContainer: (container: HTMLElement | null) => void;
}

/**
 * 滚动与窗口尺寸变化:文档上一个捕获阶段的滚动监听收下滚动口、视口与任何祖先的滚动。
 * 滚动的是列表的祖先却不是当前滚动口(它后来才变得可滚动)时重找滚动口。回调经 ref 取最新,只随滚动口本身重订阅。
 */
function useScrollEvents({ list, container, active, update, setContainer }: ScrollEventsInput) {
  const latest = useRef(update);
  latest.current = update;
  useEffect(() => {
    if (!active || !list) return undefined;
    const onScroll = (event: Event) => {
      const target = event.target;
      if (target instanceof Element && target !== container && target.contains(list)) setContainer(nearestScrollContainer(list));
      latest.current();
    };
    const onResize = () => latest.current();
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onResize);
    };
  }, [list, container, active, setContainer]);
}

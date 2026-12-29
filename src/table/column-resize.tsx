"use client";

/**
 * 表头列宽拖柄(`resizable` 列)。antd 6 Table 没有内置列宽拖动,这里挂在它的公开扩展点上:
 * 列的 `onHeaderCell` 带上拖柄参数,`components.header.cell` 把拖柄画在 `<th>` 右沿。
 *
 * - 指针:Pointer Events + `setPointerCapture`(鼠标、触屏、触控笔同一套)。拖动中的宽度每帧最多写一次,直接写到
 *   `<col>` / `<table>` 上(`column-resize-dom.ts`),不进 React 状态、整张表不重渲染;松手才写进列状态。
 *   还没有用户列宽时,拿起那一下先按量到的各列宽度切到定宽布局(一次重渲染);
 * - 取消:Esc(`useEscapeCapture`,拖动期间入栈)、`pointercancel`、指针捕获丢失 —— 还原、不写入;
 * - 键盘:拖柄可聚焦(`role="separator"`,`aria-valuenow` / `aria-valuemin` / `aria-valuemax` / `aria-valuetext`),
 *   ←/→ 每次 16px,按住 Shift 64px;
 * - 起算宽度:有用户列宽后用存下的宽度(定宽布局不撑满,存的就是画的);之前用屏幕上量到的宽度;
 * - 上下限 = 列的 `minWidth` → 预设宽度(`COLUMN_WIDTH`)→ 64px,到 `MAX_COLUMN_WIDTH`;
 * - 双击拖柄:这一列回到列定义的宽度(`onReset`,没有列设置按钮的表格靠它恢复;提示文案 `labels.resizeHint`);
 * - 拖柄上的点击不冒泡到 `<th>`(表头排序不会被误触发);
 * - 测宽行只渲染列标题、不经 `header.cell`,所以拖柄与它的 testId 不会出现第二份。
 */

import { useRef, useState, type ComponentType, type ElementType, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { TableProps } from "antd";
import type { ColumnsType } from "antd/es/table";

import { useEscapeCapture } from "../primitives/escape-capture";
import { applyDragWidth, dragTargetsOf, restoreDragTargets, type DragTargets } from "./column-resize-dom";
import { MAX_COLUMN_WIDTH, TOOL_COLUMN_KEYS, columnIdOf, edgeLeavesOf, effectiveWidthOf, headerMinWidthOf, resizeFloorOf, type ColumnState, type ColumnWidthDraft } from "./column-state";
import { headerTextOf } from "./node-text";
import { columnTitleText } from "./table-cards-columns";
import type { MobileColumn } from "./table-columns";

type TableComponents<T> = TableProps<T>["components"];

/** 每次按键改动的宽度(px);按住 Shift 时乘 4。 */
export const RESIZE_KEY_STEP = 16;

/** 一个拖柄需要的全部参数(经 `onHeaderCell` 交给表头单元格)。 */
export interface ColumnResizeSpec {
  id: string;
  title: string;
  width: number;
  min: number;
  /** 已有用户列宽(定宽布局):起算用 `width`,不再量屏幕。 */
  sized: boolean;
  /** 读屏名字前缀(`labels.resizeColumn`)。 */
  label: string;
  /** 悬浮提示(`labels.resizeHint`:拖动改宽、双击恢复)。 */
  hint: string;
  testId: string | undefined;
  /** 还没有用户列宽时,拿起那一下切到定宽布局(`baseline` = 量到的各列宽度);`null` = 取消。 */
  onDraft: (draft: ColumnWidthDraft | null) => void;
  onCommit: (width: number, baseline: Readonly<Record<string, number>>) => void;
  /** 双击:去掉这一列的用户列宽。 */
  onReset: () => void;
}

/** 表头里各列的实际宽度(按 `data-col-id`);未布局时为空。 */
function measureHeader(cell: Element | null): Record<string, number> {
  const widths: Record<string, number> = {};
  const head = cell?.closest("thead");
  for (const th of head?.querySelectorAll<HTMLElement>("[data-col-id]") ?? []) {
    const width = th.getBoundingClientRect().width;
    const id = th.getAttribute("data-col-id");
    if (id && width > 0) widths[id] = width;
  }
  return widths;
}

function isRtl(element: Element | null): boolean {
  return element ? getComputedStyle(element).direction === "rtl" : false;
}

interface DragState {
  handle: HTMLElement;
  cell: HTMLTableCellElement;
  startX: number;
  startWidth: number;
  rtl: boolean;
  baseline: Record<string, number>;
  /** 拿起时的 `aria-valuenow`(还原用:React 只按属性变化改 DOM)。 */
  aria: string;
  /** 拿起时切到了定宽布局(要在取消时退回)。 */
  drafted: boolean;
  width: number | null;
  frame: number;
  targets: DragTargets | null;
}

function keyDelta(event: KeyboardEvent<HTMLElement>, rtl: boolean): number {
  const step = event.shiftKey ? RESIZE_KEY_STEP * 4 : RESIZE_KEY_STEP;
  if (event.key === "ArrowRight") return rtl ? -step : step;
  if (event.key === "ArrowLeft") return rtl ? step : -step;
  return 0;
}

// 粗指针(触屏 / 触控笔)的命中区加宽到 16px,细指针 8px;可见的竖线始终贴在右沿。
const HANDLE_CLASS =
  "absolute inset-y-0 end-0 z-10 w-2 pointer-coarse:w-4 cursor-col-resize touch-none select-none outline-none " +
  "after:absolute after:inset-y-2 after:end-0 after:w-0.5 after:rounded-full after:bg-transparent " +
  "hover:after:bg-[rgb(var(--action))] focus-visible:after:bg-[rgb(var(--amber))]";

function setAria(handle: HTMLElement, width: number | string): void {
  handle.setAttribute("aria-valuenow", String(width));
  handle.setAttribute("aria-valuetext", `${width}px`);
}

/** 写一帧:`<col>` / `<table>` 宽度 + 拖柄的 aria 值。 */
function paint(current: DragState): void {
  current.frame = 0;
  if (current.width === null) return;
  if (!current.targets) current.targets = dragTargetsOf(current.cell, current.startWidth);
  if (current.targets) applyDragWidth(current.targets, current.width);
  setAria(current.handle, current.width);
}

/** 还原 DOM(写入或取消之前都先还原,之后由 React 按列状态重画)。 */
function unpaint(current: DragState): void {
  if (current.frame) cancelAnimationFrame(current.frame);
  if (current.targets) restoreDragTargets(current.targets);
  // 拿起时切到定宽:拿起前的 aria 是列定义的旧宽度,按起始宽度还原(松手在原位时 React 不会重写这个属性)。
  setAria(current.handle, current.drafted ? current.startWidth : current.aria);
}

function useResizeDrag(spec: ColumnResizeSpec, clamp: (value: number) => number) {
  const drag = useRef<DragState | null>(null);
  const [dragging, setDragging] = useState(false);
  const end = (commit: boolean) => {
    const current = drag.current;
    drag.current = null;
    if (!current) return;
    setDragging(false);
    unpaint(current);
    if (commit && current.width !== null) spec.onCommit(current.width, current.baseline);
    else if (current.drafted) spec.onDraft(null);
  };
  useEscapeCapture(dragging, () => end(false));
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    // 不让拖动选中文字,也不让表头 / 行拖拽接到这次按下。
    event.preventDefault();
    event.stopPropagation();
    const handle = event.currentTarget;
    const cell = handle.closest("th");
    if (!cell) return;
    const startWidth = spec.sized ? spec.width : clamp(cell.getBoundingClientRect().width || spec.width);
    const baseline = measureHeader(cell);
    drag.current = { handle, cell, aria: handle.getAttribute("aria-valuenow") ?? "", startX: event.clientX, startWidth, rtl: isRtl(cell), baseline, drafted: !spec.sized, width: null, frame: 0, targets: null };
    handle.setPointerCapture?.(event.pointerId);
    handle.focus();
    setDragging(true);
    if (!spec.sized) spec.onDraft({ id: spec.id, width: startWidth, baseline });
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current) return;
    const delta = event.clientX - current.startX;
    const next = clamp(current.startWidth + (current.rtl ? -delta : delta));
    if (next === current.width) return;
    current.width = next;
    if (!current.frame) current.frame = requestAnimationFrame(() => paint(current));
  };
  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: () => end(true),
    // 指针被系统收走(滚动手势、元素被移除…)、捕获丢失:都按取消处理。正常松手时 pointerup 先到,这里已无事可做。
    onPointerCancel: () => end(false),
    onLostPointerCapture: () => end(false),
  };
}

export function ColumnResizeHandle(spec: ColumnResizeSpec) {
  const { title, width, min, sized, label, hint, testId, onCommit, onReset } = spec;
  const clamp = (value: number) => Math.min(MAX_COLUMN_WIDTH, Math.max(min, Math.round(value)));
  const pointer = useResizeDrag(spec, clamp);
  // 还没有用户列宽时,读屏报的是聚焦时量到的实际宽度(`max-content` 画出的宽度常不等于列定义)。
  const [measured, setMeasured] = useState<number | null>(null);
  const shown = sized ? width : (measured ?? width);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const cell = event.currentTarget.closest("th");
    const delta = keyDelta(event, isRtl(cell));
    if (delta === 0) return;
    event.preventDefault();
    event.stopPropagation();
    const start = sized ? width : cell?.getBoundingClientRect().width || width;
    onCommit(clamp(start + delta), measureHeader(cell));
  };
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={`${label} ${title}`}
      aria-valuenow={shown}
      aria-valuemin={min}
      aria-valuemax={MAX_COLUMN_WIDTH}
      aria-valuetext={`${shown}px`}
      tabIndex={0}
      title={hint}
      className={HANDLE_CLASS}
      data-part="col-resize"
      data-test-id={testId}
      {...pointer}
      onFocus={(event) => {
        if (sized) return;
        const rect = event.currentTarget.closest("th")?.getBoundingClientRect().width;
        setMeasured(rect ? clamp(rect) : null);
      }}
      onKeyDown={onKeyDown}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => {
        event.stopPropagation();
        onReset();
      }}
    />
  );
}

interface HeaderCellProps {
  euiResize?: ColumnResizeSpec;
  children?: ReactNode;
  [prop: string]: unknown;
}

function resizableCell(Inner: ElementType): ComponentType<HeaderCellProps> {
  function ResizableHeaderCell({ euiResize, children, ...rest }: HeaderCellProps) {
    if (!euiResize && rest["data-header-resized"] !== "true") return <Inner {...rest}>{children}</Inner>;
    return (
      <Inner {...rest}>
        <span className="block min-w-0 overflow-hidden text-ellipsis whitespace-nowrap" data-part="header-title">
          {children}
        </span>
        {euiResize ? <ColumnResizeHandle {...euiResize} /> : null}
      </Inner>
    );
  }
  return ResizableHeaderCell;
}

const DEFAULT_CELL = resizableCell("th");
const OWN_CELLS = new WeakSet<object>([DEFAULT_CELL]);
const HOST_CELLS = new WeakMap<object, ComponentType<HeaderCellProps>>();

const WRAPPED = new WeakMap<object, unknown>();
let wrappedEmpty: unknown = null;

/**
 * 给 `components` 补上带拖柄的 `header.cell`;宿主自己的 `header.cell` 留在内层(按身份缓存)。
 * 同一份输入返回同一份结果:每次渲染调用也不换 `components` 身份。
 */
export function resizableComponents<T>(components: TableComponents<T>): TableComponents<T> {
  const cached = components ? WRAPPED.get(components) : wrappedEmpty;
  if (cached) return cached as TableComponents<T>;
  const result = wrapHeaderCell(components);
  if (components) WRAPPED.set(components, result);
  else wrappedEmpty = result;
  return result;
}

function wrapHeaderCell<T>(components: TableComponents<T>): TableComponents<T> {
  const host = components?.header?.cell as ElementType | undefined;
  if (host && typeof host !== "string" && OWN_CELLS.has(host)) return components;
  let cell = DEFAULT_CELL;
  if (host && host !== "th") {
    const key = host as object;
    cell = HOST_CELLS.get(key) ?? resizableCell(host);
    HOST_CELLS.set(key, cell);
    OWN_CELLS.add(cell);
  }
  return { ...components, header: { ...components?.header, cell } };
}

export interface ResizeContext {
  state: ColumnState;
  /** 已有用户列宽(定宽布局)。 */
  sized: boolean;
  draft: ColumnWidthDraft | null;
  label: string;
  hint: string;
  testId: string | undefined;
  onDraft: (draft: ColumnWidthDraft | null) => void;
  onCommit: (id: string, width: number, baseline: Readonly<Record<string, number>>) => void;
  onReset: (id: string) => void;
}

type HeaderCellFn<T> = NonNullable<MobileColumn<T>["onHeaderCell"]>;
type AnyColumn<T> = MobileColumn<T> & { children?: ColumnsType<T> };

function resizeSpecOf<T>(column: MobileColumn<T>, id: string, context: ResizeContext, edge: boolean): ColumnResizeSpec {
  return {
    id,
    title: columnTitleText(column),
    width: effectiveWidthOf(column, context.state, context.draft, edge),
    min: resizeFloorOf(column),
    sized: context.sized,
    label: context.label,
    hint: context.hint,
    testId: context.testId ? `${context.testId}-col-resize-${id}` : undefined,
    onDraft: context.onDraft,
    onCommit: (width, baseline) => context.onCommit(id, width, baseline),
    onReset: () => context.onReset(id),
  };
}

function isUserNarrowedHeader<T>(column: MobileColumn<T>, id: string, context: ResizeContext, edge: boolean): boolean {
  const userSized = context.draft?.id === id || context.state.widths[id] !== undefined;
  return userSized && effectiveWidthOf(column, context.state, context.draft, edge) < headerMinWidthOf(column, edge);
}

/**
 * 叶子列(含列组里的)的 `onHeaderCell` 加上 `data-col-id`(量宽用),`resizable` 列再带拖柄参数;
 * 用户主动把列宽拖窄到表头需求以下时加 `data-header-resized="true"` 与 `title` 悬浮提示;宿主的 `onHeaderCell` 照常合并。
 */
export function withResizeHeaders<T>(columns: ColumnsType<T>, context: ResizeContext, edges: ReadonlySet<object> = edgeLeavesOf(columns)): ColumnsType<T> {
  return (columns as readonly AnyColumn<T>[]).map((column) => {
    if (column.children) return { ...column, children: withResizeHeaders(column.children, context, edges) };
    const id = columnIdOf(column);
    if (!id) return column;
    const host = column.onHeaderCell;
    const edge = edges.has(column);
    const spec = column.resizable ? resizeSpecOf(column, id, context, edge) : undefined;
    const narrowed = isUserNarrowedHeader(column, id, context, edge);
    const titleText = narrowed ? headerTextOf(column) || undefined : undefined;
    const onHeaderCell: HeaderCellFn<T> = (col) => {
      const base = host?.(col);
      return {
        ...base,
        "data-col-id": id,
        ...(narrowed ? { "data-header-resized": "true", title: (base as { title?: string } | undefined)?.title ?? titleText } : {}),
        ...(spec ? { euiResize: spec } : {}),
      } as ReturnType<HeaderCellFn<T>>;
    };
    return { ...column, onHeaderCell };
  });
}

/** 按整表开关可以加拖柄的叶子列:有列 id、不是工具列、不是操作列(宽度按按钮档位,钉在末尾)、列自己没写 `resizable`。 */
function takesDefaultHandle<T>(column: AnyColumn<T>): boolean {
  const id = columnIdOf(column);
  return id !== "" && !TOOL_COLUMN_KEYS.has(id) && column.kind !== "actions" && column.resizable === undefined;
}

/**
 * 整表拖柄开关(`TableColumnDefaultsProvider` 的 `resizable` / 表格 `resizableColumns`)落到叶子列上:
 * `true` 给没写 `resizable` 的数据列加上;`false` 去掉全部。没有改动时原样返回(身份不变)。
 */
export function withResizableDefault<T>(columns: ColumnsType<T>, on: boolean): ColumnsType<T> {
  let changed = false;
  const walk = (list: readonly AnyColumn<T>[]): AnyColumn<T>[] =>
    list.map((column) => {
      if (Array.isArray(column.children) && column.children.length > 0) {
        const children = walk(column.children as readonly AnyColumn<T>[]);
        return children.every((child, index) => child === column.children?.[index]) ? column : { ...column, children: children as ColumnsType<T> };
      }
      const next = on ? takesDefaultHandle(column) : column.resizable === true;
      if (!next) return column;
      changed = true;
      return { ...column, resizable: on };
    });
  const result = walk(columns as readonly AnyColumn<T>[]);
  return changed ? (result as ColumnsType<T>) : columns;
}

/** 列里有没有 `resizable` 的叶子列(含列组里的)。 */
export function hasResizableColumn<T>(columns: ColumnsType<T>): boolean {
  return (columns as readonly AnyColumn<T>[]).some((column) => (column.children ? hasResizableColumn(column.children) : column.resizable === true));
}

"use client";

/**
 * 表格的虚拟滚动(`virtual` 属性,`DataTable` / `ClientTable` / `DataTableShell` 共用):antd 6 `Table virtual` 的薄接线。
 *
 * antd 虚拟表要求 `scroll.x` / `scroll.y` 都是数字:
 *   - `scroll.x` = 列宽之和,由 `table-scroll.ts`(`tableScrollOf` 的 `virtualHeight`)统一算;
 *   - `scroll.y` = 表体高度:`virtual={{ height }}` 直接给;`virtual` (= `true`) 填满父容器 ——
 *     根节点改成 `flex h-full flex-col`,表格所在的框 `flex-1` 吃掉剩余高度,表体高度 = 框高 − 表格的其余部分
 *     (表头、分页、空状态)。尺寸只经 `useElementSize`:框、antd 表格外层、虚拟表体三处;表格其余部分的高度
 *     与表体高度无关,所以一次就收敛。父容器没有确定高度(框高随内容走)、还没有行时保持
 *     `VIRTUAL_FALLBACK_HEIGHT`(行少时表体自然收到行高,行多了再长回缺省高度)。
 *
 * 自动虚拟(`resolveVirtual`):`ClientTable` `pagination={false}` / `DataTableShell` 不给 `pagination` 时,行数超过
 * `AUTO_VIRTUAL_ROWS`(200)且没用 `sortable` / `rowMotion` / `expandable` / `antdProps.components` / 宿主 `summary` /
 * 合并列(列选项 `merge`)/ 函数 `rowKey`(从外面看不出它是否只按记录取 key),宿主又没给 `virtual`,就按 `virtual` (= `true`) 填满父容器;
 * `virtual={false}` 明确关掉,`virtual` / `{ height }` 强制打开。
 *
 * 强制打开时宿主自己保证两点:`summary` 直接返回 `<Table.Summary fixed="bottom">`(antd 虚拟表体只画吸底 / 吸顶的
 * 合计,普通合计行与包了一层组件的合计被静默丢掉);函数 `rowKey` 只按记录取 key(虚拟列表调 `rowKey(record)`
 * 不带序号,按序号取的 key 全部撞成同一个)。行动画(`rowMotion`)同理:key 要随记录走,按序号取的 key 在排序 / 翻页后
 * 认错行。
 *
 * 虚拟模式下不生效(rc-table 换掉了表体):表头测宽行静默化(表头 testId 请用 `.ant-table-thead` 限定)、
 * 单元格悬停补 `title`(溢出提示)、行拖拽排序(与 `sortable` 同时给 → 开发期抛错)、
 * 行动画(`rowMotion` 自动关掉:滚出视口的行本来就会卸载);列宽按 `width`(没给的按下限)定死,`scroll.x` 取列宽之和。
 * 显式 `virtual` 时列选项 `merge` 不生效(单元格一行一格,见 `table-merge`)。
 * 手机卡片形态不受影响(卡片不虚拟化)。`virtual` 需要 `columns` 属性(JSX 子元素写列 → 开发期抛错)。
 * 拖动表头改列宽时,虚拟表体的单元格(div + 内联宽度)在松手后才跟上,拖动过程中只有表头跟手。
 */

import { useLayoutEffect, useState, type ReactNode } from "react";

import { useElementSize } from "../primitives/use-element-size";
import { hasMergeColumn } from "./table-merge";

// 库以源码发布,由宿主打包器把 `process.env.NODE_ENV` 内联成字面量(同 table-measure)。
declare const process: { readonly env: { readonly NODE_ENV?: string } };

/** 固定表体高度的写法。 */
export interface TableVirtualConfig {
  /** 表体高度(px),即 `scroll.y`;表头、分页不算在内。 */
  height: number;
}

/** `true` = 填满父容器(父容器要有确定高度);对象 = 固定表体高度。 */
export type TableVirtual = boolean | TableVirtualConfig;

/** 填满模式量不到父容器高度(未布局、父容器没有确定高度)时的表体高度。 */
export const VIRTUAL_FALLBACK_HEIGHT = 480;

/** 表体至少留这么高(父容器很矮时仍能看到几行)。 */
const MIN_VIRTUAL_HEIGHT = 120;

const FILL_ROOT_CLASS = "flex h-full min-h-0 flex-col";
const FILL_FRAME_CLASS = "min-h-0 flex-1";

export interface TableVirtualLayout {
  /** 表体高度(`scroll.y`);`undefined` = 不是虚拟模式。 */
  height: number | undefined;
  /** 填满父容器:根节点加 `rootClassName`,表格包进 `frameRef`(callback ref)/ `frameClassName` 的框。 */
  fill: boolean;
  rootClassName: string;
  frameClassName: string;
  frameRef: (element: HTMLDivElement | null) => void;
}

interface VirtualParts {
  table: Element | null;
  body: Element | null;
}

/** 虚拟模式与行拖拽排序不能同时用:rc-table 的虚拟表体不走 `components.body.row`,拖柄与落点都不存在。 */
export function assertVirtualCombination(virtual: TableVirtual | undefined, sortable: unknown): void {
  if (process.env.NODE_ENV === "production" || !virtual || !sortable) return;
  throw new Error("EasyUI 表格:`virtual` 与 `sortable` 不能同时使用(虚拟表体没有可拖动的行)。请去掉其中一个。");
}

function findParts(frame: HTMLElement | null): VirtualParts {
  return {
    table: frame?.querySelector(".ant-table-wrapper") ?? null,
    body: frame?.querySelector(".ant-table-tbody-virtual-holder") ?? null,
  };
}

/** 已找到的两处都还挂在文档里(antd 换掉表体时旧节点会脱离)。 */
function partsAttached(parts: VirtualParts): boolean {
  return Boolean(parts.table?.isConnected && parts.body?.isConnected);
}

/**
 * antd 表格外层与虚拟表体:框挂上时找一次,之后只在框里的 DOM 增删(`MutationObserver`,只看 childList)
 * 且原来的节点已脱离 / 还没找到时再找 —— 不在每次提交后都查 DOM。身份不变不重渲染。
 * `frame` 是框元素本身(callback ref 存进 state):卡片 ↔ 表格来回切换时框卸载又重挂,观察器跟着换到新框上。
 */
function useVirtualParts(frame: HTMLDivElement | null, fill: boolean): VirtualParts | null {
  const [parts, setParts] = useState<VirtualParts | null>(null);
  useLayoutEffect(() => {
    if (!fill || !frame) {
      setParts(null);
      return;
    }
    let current = findParts(frame);
    const publish = () => setParts((previous) => (previous?.table === current.table && previous?.body === current.body ? previous : current));
    publish();
    if (typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(() => {
      if (partsAttached(current)) return;
      current = findParts(frame);
      publish();
    });
    observer.observe(frame, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [frame, fill]);
  return parts;
}

/**
 * 框是否有确定高度:框高 ≠ 表格外层高。框高随内容走(父容器 `height: auto`)时两者永远相等;
 * 有确定高度时只在收敛后才相等 —— 那时保持上一次算出的值。
 */
function fillHeightOf(frame: number, table: number, body: number, hasBody: boolean): number | undefined {
  if (frame <= 0 || table <= 0 || !hasBody) return undefined;
  if (Math.abs(frame - table) <= 1) return undefined;
  const chrome = Math.max(0, table - body);
  return Math.max(MIN_VIRTUAL_HEIGHT, Math.floor(frame - chrome));
}

/**
 * 填满模式的表体高度:框高 − (表格总高 − 表体高)。量不出来(未布局、没有行 → 没有虚拟表体、
 * 框高随内容走)时保持上一次的值,初值 `VIRTUAL_FALLBACK_HEIGHT`;所以父容器没有确定高度时一直是缺省高度,
 * 不会被第一次渲染的空表 / 少量行锁成小高度。
 */
function useFillHeight(frameElement: HTMLDivElement | null, fill: boolean): number {
  const parts = useVirtualParts(frameElement, fill);
  const frame = useElementSize(frameElement, { enabled: fill });
  const table = useElementSize(parts?.table ?? null, { box: "border", enabled: fill });
  const body = useElementSize(parts?.body ?? null, { box: "border", enabled: fill });
  const [kept, setKept] = useState(VIRTUAL_FALLBACK_HEIGHT);
  const next = fillHeightOf(frame.height, table.height, body.height, Boolean(parts?.body));
  if (next !== undefined && next !== kept) setKept(next);
  return next ?? kept;
}

/** `{ height }` 必须是正的有限数(0 / 负数 / NaN 时 rc-virtual-list 会静默地不虚拟化):开发期抛错,生产环境退回缺省高度。 */
function fixedHeightOf(config: TableVirtualConfig): number {
  const { height } = config;
  if (Number.isFinite(height) && height > 0) return height;
  if (process.env.NODE_ENV !== "production") {
    throw new Error(`EasyUI 表格:\`virtual.height\` 必须是正数(收到 ${String(height)})。`);
  }
  return VIRTUAL_FALLBACK_HEIGHT;
}

/** 不分页、行数超过它时自动打开虚拟滚动(宿主没给 `virtual`)。 */
export const AUTO_VIRTUAL_ROWS = 200;

export interface AutoVirtualInput {
  /** 宿主的 `virtual`:给了(含 `false`)就照它,不自动。 */
  virtual: TableVirtual | undefined;
  /** 表格自己分页(分页时一页至多几十行,不需要虚拟)。 */
  paged: boolean;
  rowCount: number;
  /** 用着虚拟表体不支持的功能:见 `AutoVirtualBlockers`。 */
  unsupported: boolean;
}

/**
 * 实际生效的 `virtual`:宿主给了就照它(`false` = 明确不要,`true` / `{ height }` = 强制);
 * 否则不分页 + 行数 > `AUTO_VIRTUAL_ROWS` + 没有不支持的功能时取 `true`(填满父容器,量不到时表体 480px)。
 */
export function resolveVirtual({ virtual, paged, rowCount, unsupported }: AutoVirtualInput): TableVirtual | undefined {
  if (virtual !== undefined) return virtual;
  return !paged && !unsupported && rowCount > AUTO_VIRTUAL_ROWS ? true : undefined;
}

/** 表格上与虚拟表体不兼容、会挡住自动虚拟的那几项属性。 */
export interface AutoVirtualBlockers {
  sortable?: unknown;
  rowMotion?: unknown;
  expandable?: unknown;
  antdProps?: { components?: unknown };
  /** 列用 JSX 子元素写(`DataTableShell` 不给 `columns`):虚拟表要 `columns` 属性。 */
  jsxColumns?: boolean;
  /** 宿主的 `summary`:antd 虚拟表体只画 `fixed` 的合计,普通合计行会被静默丢掉。 */
  summary?: unknown;
  /**
   * 宿主的 `rowKey`:虚拟列表只调 `rowKey(record)`,不给序号。函数 key 是否只按记录取值从外面判断不了
   * (`(_row, index = 0) => String(index)` 的 `length` 是 1),所以函数 key 一律要宿主显式给 `virtual`。
   */
  rowKey?: unknown;
  /** 表格的列:有合并列(`merge`)时不自动虚拟 —— 虚拟表体里合并不生效,自动打开会让合并悄悄消失。 */
  columns?: readonly object[];
}

/** 行 key 能否保证按记录取值:缺省(`key` 字段)或字段名可以;函数不行(可能按序号取)。 */
export function recordRowKey(rowKey: unknown): boolean {
  return rowKey === undefined || typeof rowKey === "string";
}

/**
 * 用了 `sortable` / `rowMotion` / `expandable` / `antdProps.components` / `summary` / 合并列之一、`rowKey` 是函数,
 * 或列用 JSX 写 → 不自动打开虚拟滚动(要虚拟就显式给 `virtual`)。
 */
export function autoVirtualBlocked({ sortable, rowMotion, expandable, antdProps, jsxColumns, summary, rowKey, columns }: AutoVirtualBlockers): boolean {
  return [sortable, rowMotion, expandable, antdProps?.components, jsxColumns, summary, !recordRowKey(rowKey), hasMergeColumn(columns)].some(Boolean);
}

/** `virtual` 属性 → 表体高度与填满父容器的接线。 */
export function useTableVirtual(virtual: TableVirtual | undefined, sortable: unknown): TableVirtualLayout {
  assertVirtualCombination(virtual, sortable);
  const fill = virtual === true;
  // callback ref:框随卡片 / 表格形态切换卸载、重挂,量高度的观察器要跟着真正挂着的那个框走。
  const [frame, frameRef] = useState<HTMLDivElement | null>(null);
  const filled = useFillHeight(frame, fill);
  const height = !virtual ? undefined : fill ? filled : fixedHeightOf(virtual as TableVirtualConfig);
  return {
    height,
    fill,
    rootClassName: fill ? FILL_ROOT_CLASS : "",
    frameClassName: fill ? FILL_FRAME_CLASS : "",
    frameRef,
  };
}

/** 根节点类名补上填满模式的类。 */
export function virtualRootClassName(base: string, layout: TableVirtualLayout): string {
  return layout.rootClassName ? `${base} ${layout.rootClassName}` : base;
}

/** 填满模式下把表格包进量高度的框;其余情况原样返回(不多一层 DOM)。 */
export function VirtualFrame({ layout, children }: { layout: TableVirtualLayout; children: ReactNode }) {
  if (!layout.fill) return <>{children}</>;
  return (
    <div ref={layout.frameRef} className={layout.frameClassName} data-part="virtual-frame">
      {children}
    </div>
  );
}

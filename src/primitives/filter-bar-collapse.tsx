"use client";

/**
 * 可折叠筛选栏(`FilterBar collapsible`)的控件区 —— 查询表单折叠。
 *
 * 桌面:按容器宽度分 1–4 列等宽网格,收起时只显示第一行(少一格给操作区),操作区(查询 / 重置 / trailing /
 * 「展开(N)」)占第一行最后一格,其余条件在下方经 `CollapseReveal` 展开(MotionPolicy / `motion`)。
 * 展开后操作区不挪位置,「收起」就在刚才点「展开」的地方。
 * 紧凑版式(`useCompactLayout`,手机 / 窄工作区):只留第一格(通常是关键字),其余收进「筛选」折叠开关
 * (`FilterDisclosure`,与表格卡片工具条同一个)。
 * 收起区的控件始终挂载(惰性 + aria-hidden):Form 字段值、草稿与 test id 不受开关影响。
 * 但跨列数断点或桌面 / 紧凑切换时,格子会换父节点而重新挂载:绑定 Form 的字段值不丢(在 Form 里),
 * 不绑定 form 的非受控输入框会丢值、正在输入的焦点会丢 —— 宿主请用受控值或 FormField。
 */

import { useCallback, useId, useState, type ReactNode } from "react";
import { BREAKPOINTS_REM } from "../breakpoints";
import type { MotionProp } from "../motion-policy";
import { CollapseReveal } from "./collapse-reveal";
import { FilterActionsCell, FilterCollapseToggle } from "./filter-bar-actions";
import { FilterDisclosure } from "./filter-bar-disclosure";
import type { FilterBarLabels } from "./filter-bar-labels";
import type { MergedFilters } from "./filter-merge";
import { FILTER_MAX_COLUMNS, filterCells, filterVisibleCount, splitFilterCells, type FilterCell, type FilterSplit } from "./filter-bar-layout";
import { partId } from "./test-id";
import { isCompactWidth, useCompactLayoutState } from "./use-compact-layout";
import { useElementSize, type ElementSize } from "./use-element-size";

/** 静态类名(Tailwind 需要看到完整字符串)。 */
const GRID_COLUMNS: Record<number, string> = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4" };

function columnsFor(width: number): number {
  for (const [rem, columns] of BREAKPOINTS_REM.filterColumns) {
    if (isCompactWidth(width, undefined, rem)) return columns;
  }
  return FILTER_MAX_COLUMNS;
}

/** 只在跨过列数断点时重渲染;量到 0(隐藏的页签)沿用上一次。 */
function selectColumns(size: ElementSize, previous: number | undefined): number | undefined {
  return size.width > 0 ? columnsFor(size.width) : previous;
}

export interface CollapseStateOptions {
  collapsed?: boolean;
  defaultCollapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
}

/**
 * 受控 / 非受控的收起状态;非受控且没给 `defaultCollapsed` 时,收起区里有生效条件就默认展开(用户得看见是什么把列表筛窄了)。
 * 这个初值要等版式定下来(紧凑与否已知、桌面已量到列数)才算数并固定;在此之前按当前划分实时推导,
 * 避免水合帧 / 首帧按 4 列判断错。之后并入的卡片带着生效列筛选进来(`arrivals` 变了)时,用户还没点过开关就展开。
 * 用户点过开关后即固定为用户的选择。
 */
export function useCollapsedState({ collapsed, defaultCollapsed, onCollapsedChange }: CollapseStateOptions, activeHidden: number, settled: boolean, arrivals = 0) {
  const [inner, setInner] = useState<boolean | undefined>(defaultCollapsed);
  const [touched, setTouched] = useState(false);
  const [seenArrivals, setSeenArrivals] = useState(arrivals);
  if (inner === undefined && settled) setInner(activeHidden === 0);
  if (seenArrivals !== arrivals) {
    setSeenArrivals(arrivals);
    if (!touched) setInner(false);
  }
  const value = collapsed ?? inner ?? activeHidden === 0;
  const toggle = useCallback(() => {
    const next = !value;
    setTouched(true);
    if (collapsed === undefined) setInner(next);
    onCollapsedChange?.(next);
  }, [value, collapsed, onCollapsedChange]);
  return [value, toggle] as const;
}

export interface CollapsibleControlsProps extends CollapseStateOptions {
  children?: ReactNode;
  visibleCount?: number;
  activeKeys: readonly string[];
  /** 查询 / 重置 + 宿主 trailing(已组装好)。 */
  actions: ReactNode;
  /** 并进紧凑「筛选」折叠区的表格列筛选(见 filter-merge.tsx);桌面恒为空。 */
  merged: MergedFilters;
  text: FilterBarLabels;
  motion?: MotionProp;
  testId?: string;
}

export function Cells({ cells }: { cells: readonly FilterCell[] }) {
  return cells.map((cell) => (
    <div key={cell.key} className="flex min-w-0 flex-col" data-part="filter-cell" data-filter-key={cell.key}>
      {cell.node}
    </div>
  ));
}

interface LayoutProps {
  split: FilterSplit;
  collapsed: boolean;
  onToggle: () => void;
  actions: ReactNode;
  text: FilterBarLabels;
  motion?: MotionProp;
  testId?: string;
}

function DesktopLayout({ split, collapsed, onToggle, actions, text, motion, testId, columns, measureRef }: LayoutProps & { columns: number; measureRef: (node: HTMLDivElement | null) => void }) {
  const moreId = `${useId()}-more`;
  const grid = `grid ${GRID_COLUMNS[columns]} items-end gap-2`;
  const hasHidden = split.hidden.length > 0;
  return (
    <div ref={measureRef} className="flex flex-col" data-part="filter-collapse" data-columns={columns} data-collapsed={collapsed}>
      <div className={grid} data-part="filter-grid">
        <Cells cells={split.shown} />
        <FilterActionsCell className="col-end-[-1]">
          {actions}
          {hasHidden ? <FilterCollapseToggle collapsed={collapsed} activeHidden={split.activeHidden} controls={moreId} text={text} onToggle={onToggle} motion={motion} testId={testId} /> : null}
        </FilterActionsCell>
      </div>
      {hasHidden ? (
        <CollapseReveal open={!collapsed} keepMounted motion={motion} testId={partId(testId, "more")}>
          <div id={moreId} className={`${grid} pt-2`} data-part="filter-more">
            <Cells cells={split.hidden} />
          </div>
        </CollapseReveal>
      ) : null}
    </div>
  );
}

function CompactLayout({ split, collapsed, onToggle, actions, text, motion, testId, merged }: LayoutProps & { merged: MergedFilters }) {
  const aside = actions ? <FilterActionsCell className="ml-auto">{actions}</FilterActionsCell> : null;
  return (
    <div className="flex flex-col gap-2" data-part="filter-collapse" data-columns={1} data-collapsed={collapsed} data-compact="true">
      <Cells cells={split.shown} />
      {split.hidden.length > 0 || merged.present ? (
        <FilterDisclosure label={text.filters} activeCount={split.activeHidden + merged.count} open={!collapsed} onOpenChange={onToggle} aside={aside} motion={motion} testId={partId(testId, "filters")}>
          <Cells cells={split.hidden} />
          {merged.slot}
        </FilterDisclosure>
      ) : (
        aside
      )}
    </div>
  );
}

export function CollapsibleControls({ children, visibleCount, activeKeys, actions, merged, text, motion, testId, ...state }: CollapsibleControlsProps) {
  const compactState = useCompactLayoutState();
  const compact = compactState ?? false;
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const measured = useElementSize<number | undefined>(element, { axis: "width", select: selectColumns, enabled: !compact });
  const settled = compactState !== null && (compact ? merged.settled : measured !== undefined);
  const columns = measured ?? FILTER_MAX_COLUMNS;
  const split = splitFilterCells(filterCells(children), filterVisibleCount(columns, compact, visibleCount), activeKeys);
  const [collapsed, toggle] = useCollapsedState(state, split.activeHidden + merged.count, settled, merged.arrivals);
  const layout = { split, collapsed, onToggle: toggle, actions, text, motion, testId };
  if (compact) return <CompactLayout {...layout} merged={merged} />;
  return <DesktopLayout {...layout} columns={columns} measureRef={setElement} />;
}

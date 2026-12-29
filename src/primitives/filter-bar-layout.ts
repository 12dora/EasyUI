// 纯函数,不带 "use client":可折叠筛选栏的格子拆分与列数计算(思路参考 ProComponents QueryFilter 的
// processQueryFilterItems:按容器宽度定列数,收起时只留第一行,操作区占最后一格)。
import { Children, Fragment, isValidElement, type ReactElement, type ReactNode } from "react";

/** 一格筛选控件;`key` 用于和 `activeKeys`(缺省 = 胶囊 key)对应。 */
export interface FilterCell {
  key: string;
  node: ReactNode;
}

/** 列数断点在 `BREAKPOINTS_REM.filterColumns`(rem,按容器内容宽):窄于 32rem 一列、49rem 两列、66rem 三列,更宽四列。 */
export const FILTER_MAX_COLUMNS = 4;

/** FormField 的 `name`(字符串 / 数字 / 路径数组)→ 点分键;其它返回 undefined。 */
function nameKey(name: unknown): string | undefined {
  if (typeof name === "string" || typeof name === "number") return String(name);
  if (Array.isArray(name) && name.length > 0) return name.map(String).join(".");
  return undefined;
}

function elementKey(element: ReactElement<{ name?: unknown }>, index: number): string {
  return nameKey(element.props.name) ?? (element.key !== null ? String(element.key) : `#${index}`);
}

/** 展开数组与 Fragment,跳过 null / 布尔;每格的键 = 子节点的 `name`(FormField)→ React key → 序号。 */
export function filterCells(children: ReactNode): FilterCell[] {
  const cells: FilterCell[] = [];
  const visit = (node: ReactNode) => {
    Children.forEach(node, (child) => {
      if (child === null || child === undefined || typeof child === "boolean") return;
      if (isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment) {
        visit(child.props.children);
        return;
      }
      const key = isValidElement<{ name?: unknown }>(child) ? elementKey(child, cells.length) : `#${cells.length}`;
      cells.push({ key, node: child });
    });
  };
  visit(children);
  return cells;
}

export interface FilterSplit {
  shown: FilterCell[];
  hidden: FilterCell[];
  /** 收起区里生效中的条件数(展开按钮上的「(N)」)。 */
  activeHidden: number;
}

/**
 * 收起时直接显示的格数:给了 `visibleCount` 用它;否则一行减去操作区那一格(至少 1)。
 * 紧凑版式(一列)只留第一格(通常是关键字),其余进「筛选」折叠区。
 */
export function filterVisibleCount(columns: number, compact: boolean, visibleCount: number | undefined): number {
  if (compact) return Math.min(visibleCount ?? 1, 1);
  return Math.max(0, visibleCount ?? Math.max(1, columns - 1));
}

export function splitFilterCells(cells: readonly FilterCell[], visible: number, activeKeys: readonly string[]): FilterSplit {
  const shown = cells.slice(0, visible);
  const hidden = cells.slice(visible);
  const active = new Set(activeKeys);
  return { shown, hidden, activeHidden: hidden.filter((cell) => active.has(cell.key)).length };
}

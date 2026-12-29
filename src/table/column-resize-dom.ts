/**
 * 拖动列宽时的临时宽度:直接写到 `<col>` 与 `<table>` 的内联宽度上(每帧最多一次,见 column-resize.tsx),
 * 不进 React 状态 —— 拖动中整张表(列管线、antd 表体)都不重渲染;松手时先还原,再把最终宽度写进列状态,
 * 由 React 按状态重画(宿主没接受这次改动时也不会留下与状态不符的 DOM)。
 *
 * 只动这张表自己的 `<table>`(表头分离的 `scroll.y` 形态有两张),展开行里嵌套的表格不碰。
 */

interface ColTarget {
  element: HTMLElement;
  width: string;
}

interface TableTarget {
  element: HTMLElement;
  width: string;
  /** 拿起时的数字宽度(px);不是 px(`max-content` 等)时为 `null`,不跟着改。 */
  px: number | null;
}

export interface DragTargets {
  cols: ColTarget[];
  tables: TableTarget[];
  startWidth: number;
}

/** `rowspan` / `colspan` 按属性读(缺省 1)。 */
function spanOf(cell: Element, name: "rowspan" | "colspan"): number {
  return Math.max(1, Number(cell.getAttribute(name)) || 1);
}

function occupy(taken: boolean[][], row: number, col: number, cell: Element): void {
  for (let r = row; r < row + spanOf(cell, "rowspan"); r += 1) {
    const line = taken[r] ?? [];
    taken[r] = line;
    for (let c = col; c < col + spanOf(cell, "colspan"); c += 1) line[c] = true;
  }
}

/** 表头单元格对应的列序号(按 `rowSpan` / `colSpan` 排出的表格网格,列组、勾选列都算在内);找不到为 -1。 */
export function columnIndexOf(cell: HTMLTableCellElement): number {
  const head = cell.closest("thead");
  const taken: boolean[][] = [];
  const rows = head ? Array.from(head.children).filter((row) => row.tagName === "TR") : [];
  for (const [r, row] of rows.entries()) {
    let c = 0;
    for (const th of Array.from(row.children)) {
      while (taken[r]?.[c]) c += 1;
      if (th === cell) return c;
      occupy(taken, r, c, th);
      c += spanOf(th, "colspan");
    }
  }
  return -1;
}

function pxOf(value: string): number | null {
  return /^\d+(\.\d+)?px$/.test(value) ? Number.parseFloat(value) : null;
}

/** 这张表里要跟着改的 `<col>` 与 `<table>`(拿起后第一次改宽时取:那时布局已切到定宽)。 */
export function dragTargetsOf(cell: HTMLTableCellElement, startWidth: number): DragTargets | null {
  const root = cell.closest(".ant-table");
  const index = columnIndexOf(cell);
  if (!root || index < 0) return null;
  const tables = Array.from(root.querySelectorAll<HTMLElement>("table")).filter((table) => table.closest(".ant-table") === root);
  const cols = tables.flatMap((table) => {
    const col = table.querySelector(":scope > colgroup")?.children[index];
    return col instanceof HTMLElement ? [{ element: col, width: col.style.width }] : [];
  });
  return {
    cols,
    tables: tables.map((element) => ({ element, width: element.style.width, px: pxOf(element.style.width) })),
    startWidth,
  };
}

export function applyDragWidth(targets: DragTargets, width: number): void {
  for (const col of targets.cols) col.element.style.width = `${width}px`;
  for (const table of targets.tables) {
    if (table.px !== null) table.element.style.width = `${table.px + width - targets.startWidth}px`;
  }
}

export function restoreDragTargets(targets: DragTargets): void {
  for (const col of targets.cols) col.element.style.width = col.width;
  for (const table of targets.tables) table.element.style.width = table.width;
}

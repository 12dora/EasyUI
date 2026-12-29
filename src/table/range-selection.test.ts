/**
 * 用户风险:框选表格里选区外轮廓画错边 —— 矩形里面出现多余的线、Ctrl 并集的凹角缺边、单格少画边,
 * 或没选中的格子被带上选区样式。这里钉住:哪几边是外沿(只看同行相邻列 / 同列相邻行)、
 * 不在选区里不返回任何属性、class 与 `data-range-edges` 的输出,以及 table.css 里按边名画线的规则。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { rangeSelectionCellProps, rangeSelectionEdges } from "./range-selection";

type Cell = readonly [row: number, col: number];

const selectionOf =
  (cells: readonly Cell[]) =>
  (row: number, col: number): boolean =>
    cells.some(([r, c]) => r === row && c === col);

/** 把 rows × cols 的每个格子的外沿边名排成表(未选中为 "-",内部格为 "·"),方便整块比较。 */
function outline(cells: readonly Cell[], rows: number, cols: number): string[][] {
  const selected = selectionOf(cells);
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => {
      const props = rangeSelectionCellProps(rangeSelectionEdges(selected, row, col));
      const edges = props["data-range-edges"];
      return edges === undefined ? "-" : edges === "" ? "·" : edges;
    }),
  );
}

describe("rangeSelectionEdges", () => {
  it("单个格子:四边都是外沿", () => {
    expect(rangeSelectionEdges(selectionOf([[2, 3]]), 2, 3)).toEqual({ top: true, right: true, bottom: true, left: true });
  });

  it("矩形选区:只有最外一圈有边,内部格没有边", () => {
    const rect: Cell[] = [];
    for (let row = 1; row <= 3; row += 1) for (let col = 1; col <= 3; col += 1) rect.push([row, col]);
    expect(outline(rect, 5, 5)).toEqual([
      ["-", "-", "-", "-", "-"],
      ["-", "top left", "top", "top right", "-"],
      ["-", "left", "·", "right", "-"],
      ["-", "bottom left", "bottom", "right bottom", "-"],
      ["-", "-", "-", "-", "-"],
    ]);
  });

  it("一行 / 一列的选区:两端封口、长边画上下 / 左右", () => {
    expect(outline([[0, 0], [0, 1], [0, 2]], 1, 4)).toEqual([["top bottom left", "top bottom", "top right bottom", "-"]]);
    expect(outline([[0, 0], [1, 0]], 3, 1)).toEqual([["top right left"], ["right bottom left"], ["-"]]);
  });

  it("L 形并集:凹角处的格子按各自轮廓画边", () => {
    // ■ ■
    // ■ ·
    const cells: Cell[] = [[0, 0], [0, 1], [1, 0]];
    expect(outline(cells, 2, 2)).toEqual([
      ["top left", "top right bottom"],
      ["right bottom left", "-"],
    ]);
    // 左上格右、下都有邻格,只剩上、左
    expect(rangeSelectionEdges(selectionOf(cells), 0, 0)).toEqual({ top: true, right: false, bottom: false, left: true });
  });

  it("两块不相连的选区各画各的框(隔一格不算邻格)", () => {
    expect(outline([[0, 0], [0, 2]], 1, 3)).toEqual([["top right bottom left", "-", "top right bottom left"]]);
  });

  it("格子本身不在选区里:null,即使四周都选中了", () => {
    const ring: Cell[] = [[0, 1], [1, 0], [1, 2], [2, 1]];
    expect(rangeSelectionEdges(selectionOf(ring), 1, 1)).toBeNull();
  });

  it("越界邻格(下标 -1 / 超出)按「不在选区里」处理,贴着表格边缘的格子照样画外沿", () => {
    const calls: Cell[] = [];
    const selected = (row: number, col: number): boolean => {
      calls.push([row, col]);
      return row === 0 && col === 0;
    };
    expect(rangeSelectionEdges(selected, 0, 0)).toEqual({ top: true, right: true, bottom: true, left: true });
    // 只问了自己和同行 / 同列的四个邻格,没有斜角
    expect(calls).toEqual([[0, 0], [-1, 0], [0, 1], [1, 0], [0, -1]]);
  });
});

describe("rangeSelectionCellProps", () => {
  it("null(不在选区里):什么属性都不返回,不污染宿主自己的 className", () => {
    expect(rangeSelectionCellProps(null)).toEqual({});
  });

  it("在选区里:class `easy-range-cell` + 按 top right bottom left 顺序的 data-range-edges", () => {
    expect(rangeSelectionCellProps({ top: true, right: false, bottom: true, left: true })).toEqual({
      className: "easy-range-cell",
      "data-range-edges": "top bottom left",
    });
    expect(rangeSelectionCellProps({ top: true, right: true, bottom: true, left: true })["data-range-edges"]).toBe("top right bottom left");
  });

  it("内部格(四边都不是外沿):仍带 class(淡底),data-range-edges 为空串", () => {
    expect(rangeSelectionCellProps({ top: false, right: false, bottom: false, left: false })).toEqual({
      className: "easy-range-cell",
      "data-range-edges": "",
    });
  });
});

describe("table.css — 框选外轮廓", () => {
  const css = readFileSync(join(__dirname, "table.css"), "utf8");
  const block = css.slice(css.indexOf("Range selection outline"));
  const forcedAt = block.indexOf("@media (forced-colors: active)");
  const normal = block.slice(0, forcedAt);
  const forced = block.slice(forcedAt);

  it("整块在 @layer components 里:压过 @layer antd,让得出宿主 utilities(ring-*)", () => {
    expect(block).toMatch(/^Range selection outline[^\n]*\n[^\n]*\*\/\n@layer components \{/);
  });

  it("四条边各按 data-range-edges 里的边名取 2px,颜色走 --easy-range-selection(缺省 --amber),全部用内阴影不占布局", () => {
    for (const side of ["top", "right", "bottom", "left"]) {
      expect(block).toMatch(new RegExp(`\\.easy-range-cell\\[data-range-edges~="${side}"\\]\\s*\\{\\s*--easy-range-${side}: 2px;`));
    }
    expect(block).toContain("rgb(var(--easy-range-selection, var(--amber)))");
    expect(block).toContain("rgb(var(--easy-range-selection, var(--amber)) / 0.1)");
    expect(normal).not.toMatch(/\bborder\b|\bpadding\b|\bmargin\b/);
    // 0.90.1:`.easy-range-cell` 不再自己写 `box-shadow`,只给图层变量 `--easy-range-shadow`,由分割线那一块合成(见 range-selection-divider-css.test.ts)。
    expect(normal.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/(^|[\s;{])box-shadow\s*:/);
    const shadows = /\n {4}--easy-range-shadow:\s*\n([\s\S]*?);/.exec(normal)?.[1]?.split(",\n") ?? [];
    expect(shadows).toHaveLength(5);
    for (const shadow of shadows) expect(shadow.trim().startsWith("inset")).toBe(true);
  });

  it("强制颜色模式下阴影与渐变都会被去掉:改在 ::after 叠层上画真实边框(系统色 Highlight),按同样的边宽;固定列(sticky)不改定位", () => {
    expect(forced).not.toContain("gradient");
    expect(forced).toMatch(/\.easy-range-cell:not\(\.ant-table-cell-fix\)\s*\{\s*position: relative;/);
    expect(forced).toMatch(/\.easy-range-cell::after\s*\{[^}]*position: absolute;[^}]*inset: 0;[^}]*width: auto;[^}]*height: auto;[^}]*pointer-events: none;/);
    expect(forced).toContain("border: solid Highlight;");
    expect(forced).toContain("border-width: var(--easy-range-top) var(--easy-range-right) var(--easy-range-bottom) var(--easy-range-left);");
  });
});

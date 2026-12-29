/**
 * 小块网格(`TileGrid`,0.104)不变量(依赖 `installKit`):
 * `tile-grid-equal-height`:自动找页面上每个 `data-part="tile-grid"`,同一行(顶边在容差内)的相邻 `data-part="tile"` 块高度相差不超过容差(1px)。
 * 不按页面登记:任何页面、任何视口(含窄屏换行后的每一行)只要用了 `TileGrid` 就量;只有一块的行不量;不可见的块不量。
 * 词表:tile-grid / tile。
 */

/* ---------- 以下函数经 `page.evaluate` 序列化到浏览器执行:不得引用模块作用域里的任何东西 ---------- */

export function auditTileGridsInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  for (const grid of Array.from(document.querySelectorAll('[data-part="tile-grid"]')).filter(kit.visible)) {
    const rows = [];
    for (const tile of Array.from(grid.children).filter((child) => child.getAttribute("data-part") === "tile" && kit.visible(child))) {
      const rect = tile.getBoundingClientRect();
      const row = rows.find((r) => Math.abs(r.top - rect.top) <= kit.tolerance);
      if (row) row.tiles.push({ el: tile, value: rect.height });
      else rows.push({ top: rect.top, tiles: [{ el: tile, value: rect.height }] });
    }
    for (const row of rows) kit.spread(out, "tile-grid-equal-height", row.tiles, "tile height");
  }
  return out;
}

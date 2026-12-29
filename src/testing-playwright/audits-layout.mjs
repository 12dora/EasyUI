/**
 * 浏览器对齐不变量(EasyUI「构造即对齐」)的页内审计:卡片行 / 列表 / 分栏 / 横向滚动。
 * 全部经 `page.evaluate` 序列化到浏览器执行,依赖 `installKit` 先装好的 `window.__easyAlignKit`。
 * 它们读的是组件的 `data-part` 词表(card-grid-item / list-row / split-pane-* …),词表随 api-surface 快照,改名即 API 变更。
 */

/* ---------- 以下函数经 `page.evaluate` 序列化到浏览器执行:不得引用模块作用域里的任何东西 ---------- */

export function auditCardRowsInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const surfaceOf = (item) =>
    item.querySelector('[data-part="card"]') ?? item.querySelector('[data-part="label"]')?.parentElement ?? item.firstElementChild;
  const slot = (item, parts) => {
    for (const p of parts) {
      const hit = item.querySelector(`[data-part="${p}"]`);
      if (hit && kit.visible(hit)) return hit;
    }
    return null;
  };
  const bottoms = (row, rule, parts) => {
    const items = row.map((el) => slot(el, parts)).filter((x) => !!x);
    kit.spread(out, rule, items.map((el) => ({ el, value: el.getBoundingClientRect().bottom })), "bottom");
  };
  const auditRow = (row) => {
    const surfaces = row.map((el) => surfaceOf(el)).filter((x) => !!x);
    kit.spread(out, "card-row-surface", surfaces.map((el) => ({ el, value: el.getBoundingClientRect().height })), "height");
    // 卡头:CardHeader(card-header)与卡内 Section 的统一标题带(BlockHeader → section-header)都算卡头;都没有才退到 label。
    bottoms(row, "card-row-header", ["card-header", "section-header", "label"]);
    bottoms(row, "card-row-footer", ["card-footer", "footer"]);
  };
  const items = Array.from(document.querySelectorAll('[data-part="card-grid-item"],[data-part="stat-grid-item"]')).filter(kit.visible);
  // 行 = 同一网格(父元素)里顶边相差 ≤ 容差的格子。
  const rows = [];
  for (const el of items) {
    const top = el.getBoundingClientRect().top;
    const row = rows.find((r) => r.parent === el.parentElement && Math.abs(r.top - top) <= kit.tolerance);
    if (row) row.items.push(el);
    else rows.push({ parent: el.parentElement, top, items: [el] });
  }
  rows.forEach((row) => auditRow(row.items));
  return out;
}

export function auditListsInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const lineHeightOf = (title) => Number.parseFloat(getComputedStyle(title).lineHeight) || 20;
  /** 行网格 = 本行前导格的父元素(不含 below,也不会取到 below 里嵌套列表的行)。 */
  const gridOf = (row) => {
    const lead = Array.from(row.querySelectorAll('[data-part="list-row-leading"]')).find((el) => el.closest('[data-part="list-row"]') === row);
    return lead?.parentElement ?? null;
  };
  const shown = (grid, part) => {
    const el = grid.querySelector(`[data-part="${part}"]`);
    return !!el && kit.visible(el);
  };
  /** 单行行:无可见辅助行 / 右侧说明,标题未换行(高 ≤ 行高 + 容差);退场中的行不算。只在行网格里查,below 不参与。 */
  const isSingleLine = (row, grid) => {
    if (row.getAttribute("data-exiting") === "true" || shown(grid, "list-row-meta") || shown(grid, "list-row-trailing-meta")) return false;
    const title = grid.querySelector('[data-part="list-row-title"]');
    if (!title || !kit.visible(title)) return false;
    return title.getBoundingClientRect().height <= lineHeightOf(title) + kit.tolerance;
  };
  // 同一尺寸档的单行行必须等高(全页,不分列表):行里放 xs 按钮 / 链接若高出 2px,并排两列的分隔线就错开(0.75 / 0.81)。
  // 豁免的行先剔除,不参与基准(否则一行有意更矮的豁免行会让其余正常行全部报错);违规指向 list-row。
  const rowHeights = (rows) => {
    const items = [];
    for (const row of rows) {
      const grid = gridOf(row);
      if (!grid || !kit.visible(grid) || kit.ignored(row, "list-row-height") || !isSingleLine(row, grid)) continue;
      items.push({ el: row, value: grid.getBoundingClientRect().height });
    }
    kit.spread(out, "list-row-height", items, "height");
  };
  const auditList = (list) => {
    const rows = Array.from(list.querySelectorAll('[data-part="list-row"]')).filter((r) => r.closest('[data-part="list"]') === list && kit.visible(r));
    const titles = rows.map((r) => r.querySelector('[data-part="list-row-title"]')).filter((t) => !!t && kit.visible(t));
    kit.spread(out, "list-title-left", titles.map((el) => ({ el, value: el.getBoundingClientRect().left })), "left");
    for (const row of rows) {
      const lead = row.querySelector('[data-part="list-row-leading"]');
      const title = row.querySelector('[data-part="list-row-title"]');
      if (!lead || !title || !kit.visible(lead)) continue;
      const l = lead.getBoundingClientRect();
      // 首行中心按标题实际行高算(sm/md 20px、lg 24px),不写死 10px。
      const lineCentre = title.getBoundingClientRect().top + lineHeightOf(title) / 2;
      kit.push(out, { rule: "list-leading-centre", el: lead, delta: l.top + l.height / 2 - lineCentre, detail: "leading centre vs first-line centre" });
    }
  };
  // 单行行高按尺寸档全页比较,不只比同一列表:并排的两张列表(如卡片里左右两列)行高差 2px,分隔线就逐行错开。
  const bySize = new Map();
  document.querySelectorAll('[data-part="list"]').forEach((list) => {
    if (!kit.visible(list)) return;
    auditList(list);
    const size = list.getAttribute("data-size") ?? "md";
    const rows = Array.from(list.querySelectorAll('[data-part="list-row"]')).filter((r) => r.closest('[data-part="list"]') === list && kit.visible(r));
    bySize.set(size, [...(bySize.get(size) ?? []), ...rows]);
  });
  bySize.forEach((rows) => rowHeights(rows));
  return out;
}

export function auditSplitPanesInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const capOf = (container) => {
    const probe = document.createElement("div");
    probe.style.cssText = "position:absolute;visibility:hidden;width:1px;height:var(--easy-split-h);";
    container.appendChild(probe);
    const h = probe.getBoundingClientRect().height;
    probe.remove();
    return h > 0 ? h : null;
  };
  const auditSplit = (container) => {
    if (container.getAttribute("data-mode") === "document") return; // 文档模式:主栏随页滚动、侧栏吸顶,两栏本就不等高、不封顶
    const panes = Array.from(container.children).filter((c) => /^split-pane-(side|main)$/.test(c.getAttribute("data-part") ?? "") && kit.visible(c));
    if (panes.length < 2) return;
    const [a, b] = panes.map((p) => p.getBoundingClientRect());
    if (Math.abs(a.top - b.top) > kit.tolerance) return; // 已堆叠:高度 auto,不封顶
    kit.spread(out, "split-pane-equal", panes.map((el) => ({ el, value: el.getBoundingClientRect().height })), "height");
    const cap = capOf(container);
    if (cap === null) return;
    for (const p of panes) {
      const h = p.getBoundingClientRect().height;
      if (h > cap) kit.push(out, { rule: "split-pane-cap", el: p, delta: h - cap, detail: `height ${h.toFixed(1)} > cap ${cap.toFixed(1)}` });
    }
  };
  document.querySelectorAll('[data-part="split-pane"]').forEach((container) => auditSplit(container));
  return out;
}

export function auditHorizontalScrollInPage() {
  const doc = document.scrollingElement ?? document.documentElement;
  if (doc.scrollWidth <= window.innerWidth) return [];
  return [
    {
      rule: "horizontal-scroll",
      selector: "document.scrollingElement",
      delta: doc.scrollWidth - window.innerWidth,
      detail: `scrollWidth ${doc.scrollWidth} > innerWidth ${window.innerWidth}`,
    },
  ];
}

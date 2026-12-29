/**
 * 表格表头截断与单元格溢出审计(依赖 `installKit` + `installTableKit`):
 * - `table-header-truncated`:可见表头 `th`(跳过勾选/展开/拖拽等工具列与用户手拖变窄的 `th[data-header-resized="true"]`)
 *   标题文字被截断(`scrollWidth > clientWidth + 1`)或标题盒与同格排序/筛选/检索/提示图标盒相交
 *   或图标槽伸出 `<th>` / 被裁剪祖先裁掉(0.49,量法见 `kit-table.mjs`:最里层标题、可见文字、0px 宽也算截断、无包装 `th` 按内容盒量);
 * - `table-cell-overflow`(冻结列边缘格不读自身 `scrollWidth`,0.49):可见表体单元格 `td`(跳过测宽行、展开明细行、空状态行与工具列)内容超出单元格右缘且未被 `overflow: hidden/clip` 裁剪;
 * - `table-cell-clipped-control`(0.46):表体单元格里的控件(按钮、开关、勾选框、输入框;文字链接按文字截断,不算)
 *   伸出单元格内容盒(去掉内边距)且被 `<td>` 或其间的祖先裁掉 —— 被裁的按钮看不见也点不到。
 */

/* ---------- 以下函数经 `page.evaluate` 序列化到浏览器执行:不得引用模块作用域里的任何东西 ---------- */

export function auditTableHeadersInPage() {
  const kit = window.__easyAlignKit;
  if (!kit?.table) throw new Error("align kit / table kit not installed");
  const t = kit.table;
  const out = [];
  const rule = "table-header-truncated";
  const SKIP_TH = '.ant-table-selection-column,.ant-table-row-expand-icon-cell,.eui-expand-column,.ant-table-cell-scrollbar,[data-part="sort-column"],[data-header-resized="true"]';
  const say = (th, delta, text, what) => kit.report(out, { rule, el: th, delta, detail: `header "${text}" ${what}` });
  /** 没有标题包装的 `<th>`:子节点盒 vs 内容盒(不读被冻结列阴影撑大的 `scrollWidth`)。 */
  const checkBareTh = (th, text) => {
    const edges = t.contentEdges(th);
    const { box, content, delta } = t.overflowPast(th, edges.left, edges.right);
    if (box > 0 && delta > 1) say(th, delta, text, `content ${content.toFixed(1)}px > box ${box.toFixed(1)}px`);
  };
  const iconOverlap = (titleEl, tRect, icon) => {
    const iRect = icon.getBoundingClientRect();
    const unclipped = getComputedStyle(titleEl).overflowX === "visible";
    const right = unclipped ? Math.max(tRect.right, tRect.left + titleEl.scrollWidth) : tRect.right;
    const dx = Math.min(right, iRect.right) - Math.max(tRect.left, iRect.left);
    const dy = Math.min(tRect.bottom, iRect.bottom) - Math.max(tRect.top, iRect.top);
    return dx > 1 && dy > 1 ? dx : 0;
  };
  /** 图标槽必须整个落在 `<th>` 里且不被任何裁剪祖先(如外层标题)裁掉。 */
  const iconSlotOverflow = (icon, th) => {
    const rect = icon.getBoundingClientRect();
    const cell = th.getBoundingClientRect();
    return Math.max(t.clippedBeyond(icon, th), rect.right - cell.right, cell.left - rect.left);
  };
  const checkIcons = (th, titleEl, text) => {
    const icons = Array.from(th.querySelectorAll(t.ICONS)).filter(kit.visible);
    const slot = Math.max(0, ...icons.map((icon) => iconSlotOverflow(icon, th)));
    if (slot > 1) return say(th, slot, text, `icon clipped by ${slot.toFixed(1)}px`);
    const tRect = titleEl.getBoundingClientRect();
    // 标题自己里面的图标(宿主标题里的 ⓘ)随标题文字排版,挤不挤由截断判;只量标题盒之外的同格图标。
    const hit = icons.filter((icon) => !titleEl.contains(icon)).map((icon) => iconOverlap(titleEl, tRect, icon)).find((dx) => dx > 0);
    if (hit) say(th, hit, text, `overlaps icon by ${hit.toFixed(1)}px`);
  };
  const checkHeader = (th) => {
    if (th.matches(SKIP_TH)) return;
    const titleEl = t.titleOf(th);
    const text = t.visibleText(titleEl);
    if (!text) return;
    if (titleEl === th) return checkBareTh(th, text);
    const cut = t.truncation(titleEl);
    if (cut) return say(th, cut.delta, text, `scrollWidth ${cut.el.scrollWidth}px > clientWidth ${cut.width}px`);
    const clipped = t.clippedBeyond(titleEl, th);
    if (clipped > 1) return say(th, clipped, text, `title clipped by ${clipped.toFixed(1)}px`);
    checkIcons(th, titleEl, text);
  };
  Array.from(document.querySelectorAll("table thead th")).filter(kit.visible).forEach(checkHeader);
  return out;
}

export function auditTableCellsInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("align kit not installed");
  const out = [];
  const rule = "table-cell-overflow";
  const ROWS = "table tbody > tr:not(.ant-table-measure-row,.ant-table-expanded-row,.ant-table-placeholder)";
  const CELLS = `${ROWS} > td:not(.ant-table-selection-column,.ant-table-row-expand-icon-cell,.eui-expand-column,.ant-table-cell-scrollbar,[data-part="sort-column"])`;
  const clean = (text) => (text ?? "").replace(/\s+/g, " ").trim();
  const clipsX = (el, limitRight) => {
    const ox = getComputedStyle(el).overflowX;
    return (ox === "hidden" || ox === "clip" || ox === "scroll" || ox === "auto") && el.getBoundingClientRect().right <= limitRight + 1;
  };
  const isClippedByAncestor = (el, td, tdRight) => {
    for (let cur = el; cur && cur !== td; cur = cur.parentElement) {
      if (clipsX(cur, tdRight)) return true;
    }
    return false;
  };
  const descendantOverflow = (td, tdRight) => {
    let maxDelta = 0;
    for (const child of td.querySelectorAll("*")) {
      if (!kit.visible(child) || isClippedByAncestor(child, td, tdRight)) continue;
      const rect = child.getBoundingClientRect();
      const right = clipsX(child, tdRight) ? rect.right : Math.max(rect.right, rect.left + child.scrollWidth);
      maxDelta = Math.max(maxDelta, right - tdRight);
    }
    return maxDelta;
  };
  const checkCell = (td) => {
    const tdRect = td.getBoundingClientRect();
    if (tdRect.width <= 0 || clipsX(td, tdRect.right)) return;
    // 冻结列边缘格的 `::after` 阴影画在格外,会撑大 `scrollWidth`:与表头同一口径改量子节点盒(`AlignKit.table`)。
    const shadow = kit.table && td.matches(kit.table.FIX_SHADOW);
    const selfDelta = shadow ? kit.table.overflowPast(td, tdRect.left, tdRect.right).delta : td.clientWidth > 0 ? td.scrollWidth - td.clientWidth : 0;
    const delta = Math.max(selfDelta, descendantOverflow(td, tdRect.right));
    if (delta > 1) {
      const sample = clean(td.textContent).slice(0, 24);
      kit.report(out, { rule, el: td, delta, detail: `cell "${sample}" overflows right edge by ${delta.toFixed(1)}px without clipping` });
    }
  };
  Array.from(document.querySelectorAll(CELLS)).filter(kit.visible).forEach(checkCell);
  return out;
}

export function auditTableCellControlsInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("align kit not installed");
  const out = [];
  const rule = "table-cell-clipped-control";
  const ROWS = "table tbody > tr:not(.ant-table-measure-row,.ant-table-expanded-row,.ant-table-placeholder)";
  const CELLS = `${ROWS} > td:not(.ant-table-selection-column,.ant-table-row-expand-icon-cell,.eui-expand-column,.ant-table-cell-scrollbar,[data-part="sort-column"])`;
  const CONTROLS = 'button,[role="button"],[role="switch"],[role="checkbox"],input:not([type="hidden"]),select,textarea';
  const px = (value) => Number.parseFloat(value) || 0;
  const contentBox = (td) => {
    const rect = td.getBoundingClientRect();
    const style = getComputedStyle(td);
    return {
      left: rect.left + px(style.borderLeftWidth) + px(style.paddingLeft),
      right: rect.right - px(style.borderRightWidth) - px(style.paddingRight),
    };
  };
  const clips = (el) => {
    const ox = getComputedStyle(el).overflowX;
    return ox === "hidden" || ox === "clip" || ox === "scroll" || ox === "auto";
  };
  /** 控件超出某个裁剪祖先(含 `<td>`)的部分(px);没被裁返回 0。 */
  const clippedBy = (control, td, rect) => {
    let worst = 0;
    for (let cur = control.parentElement; cur; cur = cur.parentElement) {
      if (clips(cur)) {
        const box = cur.getBoundingClientRect();
        worst = Math.max(worst, rect.right - box.right, box.left - rect.left);
      }
      if (cur === td) break;
    }
    return worst;
  };
  const checkCell = (td) => {
    const box = contentBox(td);
    for (const control of td.querySelectorAll(CONTROLS)) {
      if (!kit.visible(control)) continue;
      const rect = control.getBoundingClientRect();
      const outside = Math.max(rect.right - box.right, box.left - rect.left);
      const clipped = outside > 1 ? clippedBy(control, td, rect) : 0;
      if (clipped > 1) {
        const name = (control.getAttribute("aria-label") ?? control.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 24);
        kit.report(out, { rule, el: control, delta: clipped, detail: `control "${name}" clipped by ${clipped.toFixed(1)}px outside its cell` });
      }
    }
  };
  Array.from(document.querySelectorAll(CELLS)).filter(kit.visible).forEach(checkCell);
  return out;
}

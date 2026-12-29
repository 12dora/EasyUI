/**
 * 内容类对齐不变量(依赖 `installKit`):
 * 1. `badge-row-height`:徽标不把所在行撑高(盒高不超过同行最高的兄弟 / 正文行高);
 * 2. `stat-baseline` / `stat-value-height`:指标卡数值基线同行相同,数值层(含加载占位)全页同高;
 * 3. `surface-coherence`:表格换卡片与卡片去外观同一判定(卡片列表不套在带框卡片里,表格不裸在无框表面上);
 *    `list-flush-edge` / `list-filter-left`:列表表面里表格与筛选条的左缘按版式对齐;
 *    `list-views-edge`:带框卡片里卡顶视图页签行横跨卡片内缘,首个页签与筛选条左缘对齐;
 *    `list-flush-cell-inset` / `list-flush-body-text`(0.87):贴边卡片表面里表格首列内容仍隔着表格边距、正文里非表格文字补回卡片内边距;
 * 4. `header-content-gap`:页头到下方内容的间距 = 所在栈的 gap(页头自带外边距叠上 gap 会变双倍);
 * 5. `gutter-square` / `gutter-template`:网格横竖列缝相等;工作台模板里指标行 / 主侧栏 / 纵向栈同一个列缝;
 * 6. `card-stack-gap`:纵向相邻的卡片 / 提示条 / 空状态之间不粘连(间距 ≥ 所在栈的 gap,缺省 `--ui-gap-lg`);
 * 7. `page-header-facts`:页头事实行(`page-header-fact-list`)里的 `dl[data-layout]` 必须是 inline,且每项名(dt)与值(dd)字号相同。
 * 词表:badge / status-badge / stat-grid-item / value / value-number / template-* / card / cards-body / page-header / page-header-fact-list / card-grid。
 */

/* ---------- 以下函数经 `page.evaluate` 序列化到浏览器执行:不得引用模块作用域里的任何东西 ---------- */

export function auditBadgesInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const BODY_LINE_PX = 20;
  const isFlex = (el) => /flex/.test(getComputedStyle(el).display);
  const inFlow = (el) => kit.visible(el) && !/absolute|fixed/.test(getComputedStyle(el).position);
  const others = (host, node) => Array.from(host.children).filter((c) => c !== node && inFlow(c));
  const hasText = (host) => Array.from(host.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim() !== "");
  /** 独占一个 flex 包装层(如页头的状态槽)时,行的参照是包装层所在的那一行。 */
  const rowOf = (badge) => {
    let node = badge;
    let host = badge.parentElement;
    while (host && isFlex(host) && others(host, node).length === 0 && !hasText(host)) {
      node = host;
      host = host.parentElement;
    }
    return { node, host };
  };
  /** 参照高度:flex 行取同行最高的兄弟(有文字再取行高);块 / 单元格里取所在行的行高。纵向 flex 不是「行」,不比。 */
  const referenceOf = (badge) => {
    const { node, host } = rowOf(badge);
    if (!host || (isFlex(host) && /column/.test(getComputedStyle(host).flexDirection))) return null;
    const line = !isFlex(host) || hasText(host) ? Number.parseFloat(getComputedStyle(host).lineHeight) : 0;
    return Math.max(0, Number.isFinite(line) ? line : 0, ...others(host, node).map((c) => c.getBoundingClientRect().height));
  };
  // 正常态(StatusBadge data-kind="none")渲染为继承行高的纯文字,不是胶囊徽标,不按 20px 胶囊上限量。
  document.querySelectorAll('[data-part="badge"],[data-part="status-badge"]:not([data-kind="none"])').forEach((badge) => {
    const reference = kit.visible(badge) ? referenceOf(badge) : null;
    if (!reference) return;
    const height = badge.getBoundingClientRect().height;
    // 不变量:徽标不把行撑得比 20px 正文行更高。行本身更矮(12px 说明文字的 16px 行)时,20px 的徽标是允许的。
    const allowed = Math.max(reference, BODY_LINE_PX);
    if (height <= allowed) return; // kit.push 取绝对值,比行矮不算违规
    kit.push(out, { rule: "badge-row-height", el: badge, delta: height - allowed, detail: `badge ${height.toFixed(1)}px vs row ${allowed.toFixed(1)}px` });
  });
  return out;
}

export function auditStatCardsInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  /** 基线:在数值元素末尾临时放一个 0×0 的 inline-block,它的底边就是文字基线;同步放同步取,不会被 React 观察到。 */
  const baselineOf = (el) => {
    const probe = document.createElement("span");
    probe.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
    el.appendChild(probe);
    const y = probe.getBoundingClientRect().bottom;
    probe.remove();
    return y;
  };
  const rows = [];
  for (const item of Array.from(document.querySelectorAll('[data-part="stat-grid-item"]')).filter(kit.visible)) {
    const top = item.getBoundingClientRect().top;
    const row = rows.find((r) => r.parent === item.parentElement && Math.abs(r.top - top) <= kit.tolerance);
    if (row) row.items.push(item);
    else rows.push({ parent: item.parentElement, top, items: [item] });
  }
  for (const row of rows) {
    const numbers = row.items.map((i) => i.querySelector('[data-part="value-number"]')).filter((n) => !!n && kit.visible(n));
    kit.spread(out, "stat-baseline", numbers.map((el) => ({ el, value: baselineOf(el) })), "baseline");
  }
  // 数值层 = StatCard 根节点(data-part="stat-card")的直接子节点、标签的下一个兄弟;加载占位与数值同在这一层里,
  // 所以全页同高 = 加载 → 就绪不跳。只认 StatCard 自己的那一层:卡片(Card 也带 data-tone)里 ProgressBar 页头的
  // label + value、StatCard 内嵌进度条的数值都不算。
  const layers = Array.from(document.querySelectorAll('[data-part="stat-card"] > [data-part="value"]')).filter(
    (el) => kit.visible(el) && el.previousElementSibling?.matches('[data-part="label"]'),
  );
  kit.spread(out, "stat-value-height", layers.map((el) => ({ el, value: el.getBoundingClientRect().height })), "height");
  return out;
}

export function auditListSurfacesInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const TABLE = '.eui-table, .ant-table-wrapper, [data-part="cards-body"]';
  // 表格换卡片与 Card 去外观必须同一判定:卡片列表(cards-body)只出现在无框表面,表格(.eui-table)只出现在带框表面。
  document.querySelectorAll('[data-part="card"][data-phone-surface="plain"]').forEach((card) => {
    if (!kit.visible(card)) return;
    const plain = card.getAttribute("data-surface") === "plain";
    if (card.querySelector('[data-part="cards-body"]') && !plain) {
      kit.report(out, { rule: "surface-coherence", el: card, delta: 1, detail: "cards mode inside a framed card (cards-in-card)" });
    } else if (card.querySelector(".eui-table") && plain) {
      kit.report(out, { rule: "surface-coherence", el: card, delta: 1, detail: "table mode on an unframed surface" });
    }
  });
  const innerEdges = (card) => {
    const rect = card.getBoundingClientRect();
    const style = getComputedStyle(card);
    return { left: rect.left + Number.parseFloat(style.borderLeftWidth || "0"), right: rect.right - Number.parseFloat(style.borderRightWidth || "0") };
  };
  // 视图页签条:`overflow="menu"` 或带 trailing 时 inset 内边距在外层 `tab-list-frame` 上,量它而不是里面的 tablist。
  const viewStrip = (surface) => {
    const views = surface.querySelector('[data-part="template-views"]');
    if (!views) return null;
    const frame = views.querySelector('[data-part="tab-list-frame"]');
    // 尾槽候选的外框在没有申请时是 `display: contents`(无盒子),此时量里面的 tablist。
    if (frame && getComputedStyle(frame).display !== "contents") return frame;
    return views.querySelector('[role="tablist"]');
  };
  // 卡顶视图页签:带框卡片里页签行横跨卡片内缘(下划线到边),首个页签与筛选条左缘对齐(inset)。
  const auditViews = (surface, card, filter) => {
    const tablist = viewStrip(surface);
    if (!tablist || !kit.visible(tablist) || card?.getAttribute("data-surface") !== "card") return;
    const rect = tablist.getBoundingClientRect();
    const edge = innerEdges(card);
    kit.push(out, { rule: "list-views-edge", el: tablist, delta: rect.left - edge.left, detail: `views left ${rect.left.toFixed(1)} vs card inner edge ${edge.left.toFixed(1)}` });
    kit.push(out, { rule: "list-views-edge", el: tablist, delta: rect.right - edge.right, detail: `views right ${rect.right.toFixed(1)} vs card inner edge ${edge.right.toFixed(1)}` });
    const tab = tablist.querySelector('[role="tab"]');
    if (!tab || !filter || !kit.visible(filter)) return;
    const tabLeft = tab.getBoundingClientRect().left;
    const filterLeft = filter.getBoundingClientRect().left;
    kit.push(out, { rule: "list-views-edge", el: tab, delta: tabLeft - filterLeft, detail: `first view tab left ${tabLeft.toFixed(1)} vs filter left ${filterLeft.toFixed(1)}` });
  };
  const auditSurface = (surface) => {
    const table = surface.querySelector('[data-part="template-body"]')?.querySelector(TABLE);
    const card = surface.querySelector('[data-part="card"]');
    const filter = surface.querySelector('[data-part="template-filters"]')?.firstElementChild;
    auditViews(surface, card, filter);
    if (!table || !kit.visible(table)) return;
    const left = table.getBoundingClientRect().left;
    if (card?.getAttribute("data-surface") === "card" && card.hasAttribute("data-flush")) {
      // 贴边:表格直达卡片内缘(筛选条自己补内边距,不在此比)。
      const edge = innerEdges(card).left;
      kit.push(out, { rule: "list-flush-edge", el: table, delta: left - edge, detail: `table left ${left.toFixed(1)} vs card inner edge ${edge.toFixed(1)}` });
    } else if (filter && kit.visible(filter)) {
      const filterLeft = filter.getBoundingClientRect().left;
      kit.push(out, { rule: "list-filter-left", el: table, delta: left - filterLeft, detail: `table left ${left.toFixed(1)} vs filter left ${filterLeft.toFixed(1)}` });
    }
  };
  document.querySelectorAll('[data-part="template-surface"]').forEach(auditSurface);
  return out;
}

/**
 * 贴边列表表面(`template-surface` 里 `data-surface="card"` + `data-flush` 的卡片)的内缩(0.87),两条都只报「太靠边」:
 * - `list-flush-cell-inset`:正文里第一张可见 `.eui-table` 的首个可见表头行与首个数据行的首个数据格(跳过勾选 / 展开 / 拖动 / 排序窄列,
 *   同 table.css),内容盒左缘(格子左缘 + 左边框 + 左内边距)≥ 卡片内缘 + 表格的 `--eui-table-edge`(缺省 16);
 *   前面有窄列时格子自己的左边框 + 左内边距同样 ≥ `--eui-table-edge`。
 *   抓的是宿主在 `onCell` / `onHeaderCell` 里写 `padding*` 内联样式压掉表格边距(改用表格的 `cellPaddingInline`);
 * - `list-flush-body-text`:`template-body` 里表格 / 卡片列表 / 嵌套卡片 / 绝对或固定定位元素之外、直接含文字的可见元素,
 *   内容盒左缘 ≥ 卡片内缘 + 卡片内边距(`--ui-card-pad`,缺省 16)。只往下走几层(`MAX_DEPTH`),不逐个文本节点量。
 * 允差与 `data-align-ignore` 同其他规则。
 */
export function auditListFlushInsetsInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const TOOL_CELL = '.ant-table-selection-column, .ant-table-row-expand-icon-cell, .eui-expand-column, [data-part="sort-column"], .ant-table-cell-scrollbar';
  const SKIP_SUBTREE = '.eui-table, .ant-table-wrapper, [data-part="cards-body"], [data-part="card"]';
  // StaleSlot / TabPanel / 包装层 / EmptyState / 内层 flex 各占一层,6 层会漏掉空状态里的文字。
  const MAX_DEPTH = 9;
  const px = (value, fallback) => {
    const n = Number.parseFloat(value);
    return Number.isFinite(n) ? n : fallback;
  };
  const contentLeft = (el) => {
    const style = getComputedStyle(el);
    return el.getBoundingClientRect().left + px(style.borderLeftWidth, 0) + px(style.paddingLeft, 0);
  };
  const innerLeft = (card) => card.getBoundingClientRect().left + px(getComputedStyle(card).borderLeftWidth, 0);
  const firstDataCell = (row) => (row ? Array.from(row.children).find((cell) => !cell.matches(TOOL_CELL) && kit.visible(cell)) : undefined);
  const below = (rule, el, actual, expected, what) => {
    if (actual - expected >= -kit.tolerance) return;
    kit.report(out, { rule, el, delta: actual - expected, detail: `${what} content left ${actual.toFixed(1)} < card inner edge + inset ${expected.toFixed(1)}` });
  };
  const firstVisible = (root, selector) => Array.from(root.querySelectorAll(selector)).find(kit.visible);
  /**
   * 格子自己的内缩:从「卡片内缘与格子左缘里靠右的那个」量到内容盒左缘。前面有勾选 / 展开 / 排序窄列时,
   * 格子左缘已在卡片内缘右边 32px,只量内容盒左缘会把宿主压掉的内边距漏掉。
   */
  const cellInset = (el, edge) => contentLeft(el) - Math.max(edge, el.getBoundingClientRect().left) + edge;
  const auditCells = (body, edge) => {
    const table = firstVisible(body, ".eui-table");
    if (!table) return;
    const antTable = table.querySelector(".ant-table");
    const expected = edge + px(antTable ? getComputedStyle(antTable).getPropertyValue("--eui-table-edge") : "", 16);
    const header = firstDataCell(firstVisible(table, ".ant-table-thead > tr"));
    const cell = firstDataCell(firstVisible(table, ".ant-table-tbody > tr.ant-table-row, .ant-table-tbody-virtual .ant-table-row"));
    if (header) below("list-flush-cell-inset", header, cellInset(header, edge), expected, "first header cell");
    if (cell) below("list-flush-cell-inset", cell, cellInset(cell, edge), expected, "first body cell");
  };
  const hasOwnText = (el) => Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim() !== "");
  const outOfFlow = (el) => /absolute|fixed/.test(getComputedStyle(el).position);
  /** 这一层怎么处理:`skip` 整棵跳过;`text` 自己含文字,量它;`descend` 往下找。`display: contents` 的包装层没有盒子,直接看子元素。 */
  const textStep = (el) => {
    if (el.matches(SKIP_SUBTREE)) return "skip";
    if (getComputedStyle(el).display === "contents") return "descend";
    if (!kit.visible(el) || outOfFlow(el)) return "skip";
    return hasOwnText(el) ? "text" : "descend";
  };
  const walkText = (el, depth, visit) => {
    const step = textStep(el);
    if (step === "text") visit(el);
    if (step !== "descend" || depth >= MAX_DEPTH) return;
    for (const child of Array.from(el.children)) walkText(child, depth + 1, visit);
  };
  const auditText = (body, card, edge) => {
    const expected = edge + px(getComputedStyle(card).getPropertyValue("--ui-card-pad"), 16);
    for (const child of Array.from(body.children)) walkText(child, 1, (el) => below("list-flush-body-text", el, contentLeft(el), expected, "body text"));
  };
  document.querySelectorAll('[data-part="template-surface"]').forEach((surface) => {
    const card = surface.querySelector('[data-part="card"]');
    const body = surface.querySelector('[data-part="template-body"]');
    if (!card || !body || card.getAttribute("data-surface") !== "card" || !card.hasAttribute("data-flush") || !kit.visible(card)) return;
    const edge = innerLeft(card);
    auditCells(body, edge);
    auditText(body, card, edge);
  });
  return out;
}

/**
 * 页头 → 下一块内容的间距。期望值依次取:容器是纵向 flex / grid 时取它的 gap;容器是库的外边距栈(`ui-stack-lg` / `ui-stack(-md)` /
 * `ui-stack-sm`)时取该档的行距变量(随「行距」偏好);否则 `opts.fallback`,默认 16(`spaced` 的下外边距)。
 */
export function auditHeaderGapsInPage(opts = {}) {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const fallback = opts.fallback ?? 16;
  // 与 theme.css 的三档栈一一对应:子元素之间是 margin-top: var(--ui-gap-*),容器自身没有 gap。
  const STACKS = [
    [".ui-stack-lg", "--ui-gap-lg"],
    [".ui-stack-sm", "--ui-gap-sm"],
    [".ui-stack,.ui-stack-md", "--ui-gap-md"],
  ];
  const stackGapOf = (parent, style) => {
    const stack = STACKS.find(([selector]) => parent.matches(selector));
    const value = stack ? Number.parseFloat(style.getPropertyValue(stack[1])) : Number.NaN;
    return Number.isFinite(value) ? value : null;
  };
  /** 取真正有盒的元素:`display: contents` 的包装层往里找第一个子元素;绝对 / 固定定位的不算。 */
  const boxOf = (el) => {
    let box = el;
    while (box && getComputedStyle(box).display === "contents") box = box.firstElementChild;
    return box && kit.visible(box) && !/absolute|fixed/.test(getComputedStyle(box).position) ? box : null;
  };
  const nextBox = (el) => {
    for (let n = el.nextElementSibling; n; n = n.nextElementSibling) {
      const box = boxOf(n);
      if (box) return box;
    }
    return null;
  };
  const gapOf = (parent) => {
    const style = getComputedStyle(parent);
    const stacked = /flex/.test(style.display) ? /column/.test(style.flexDirection) : /grid/.test(style.display);
    const gap = stacked ? Number.parseFloat(style.rowGap) : 0;
    return gap > 0 ? gap : (stackGapOf(parent, style) ?? fallback);
  };
  document.querySelectorAll('[data-part="page-header"]').forEach((header) => {
    // 模板里页头包在 template-header 区域里,间距看区域与下一区域之间的栈。
    const slot = !header.nextElementSibling && header.parentElement?.matches('[data-part="template-header"]') ? header.parentElement : header;
    const next = kit.visible(header) ? nextBox(slot) : null;
    const h = header.getBoundingClientRect();
    if (!next || !slot.parentElement || next.getBoundingClientRect().top < h.bottom - kit.tolerance) return;
    const actual = next.getBoundingClientRect().top - h.bottom;
    const expected = gapOf(slot.parentElement);
    kit.push(out, { rule: "header-content-gap", el: header, delta: actual - expected, detail: `gap ${actual.toFixed(1)}px vs stack gap ${expected.toFixed(1)}px` });
  });
  return out;
}

/**
 * 页头事实行:`[data-part="page-header-fact-list"]` 里每个 `dl[data-layout]` 必须是 `inline`(名与值同行紧挨着、像一行文字一样折行),
 * 且每一项的名(dt)与值(dd)计算字号相等(合计强调 `data-emphasize` 的项、手机上隐藏的项不比)。
 * 违规指向该 `dl`:布局与字号各最多报一条(字号只报第一处不齐的项)。没有 `data-layout` 的原生 `<dl>` 不判。
 */
export function auditPageHeaderFactsInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const rule = "page-header-facts";
  const SIZE_EPSILON = 0.5;
  const sizeOf = (el) => Number.parseFloat(getComputedStyle(el).fontSize);
  const childOf = (parent, tag) => Array.from(parent.children).find((c) => c.tagName === tag);
  /** 每项的 { box, dt, dd }:DescriptionList 是 `div` 包 dt + dd;原生平铺的 dt / dd 按顺序两两成对。 */
  const pairsOf = (dl) => {
    const pairs = [];
    let dt = null;
    for (const child of Array.from(dl.children)) {
      if (child.tagName === "DIV") pairs.push({ box: child, dt: childOf(child, "DT"), dd: childOf(child, "DD") });
      else if (child.tagName === "DT") dt = child;
      else if (child.tagName === "DD" && dt) {
        pairs.push({ box: child, dt, dd: child });
        dt = null;
      }
    }
    return pairs;
  };
  /** 一项名 / 值字号不一致时返回两者字号;强调项、隐藏项、缺 dt / dd 的项不比。 */
  const sizeMismatch = ({ box, dt, dd }) => {
    if (!dt || !dd || box.hasAttribute("data-emphasize") || !kit.visible(dt) || !kit.visible(dd)) return null;
    const label = sizeOf(dt);
    const value = sizeOf(dd);
    return Math.abs(value - label) < SIZE_EPSILON ? null : { label, value };
  };
  document.querySelectorAll('[data-part="page-header-fact-list"] dl[data-layout]').forEach((dl) => {
    // 嵌在另一个 dl 里的(事实值里展开的明细列表)不是事实行本身,不审
    if (!kit.visible(dl) || dl.parentElement?.closest("dl")) return;
    const layout = dl.getAttribute("data-layout");
    if (layout !== "inline") kit.report(out, { rule, el: dl, delta: 1, detail: `layout ${layout} vs inline` });
    const mismatch = pairsOf(dl).map(sizeMismatch).find(Boolean);
    if (mismatch) kit.report(out, { rule, el: dl, delta: mismatch.value - mismatch.label, detail: `dt ${mismatch.label.toFixed(1)}px vs dd ${mismatch.value.toFixed(1)}px` });
  });
  return out;
}

export function auditGuttersInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const px = (value) => {
    const n = Number.parseFloat(value);
    return Number.isFinite(n) ? n : 0;
  };
  const grids = new Set(document.querySelectorAll('[data-part="card-grid"]'));
  document.querySelectorAll('[data-part="stat-grid-item"]').forEach((item) => item.parentElement && grids.add(item.parentElement));
  for (const grid of Array.from(grids).filter(kit.visible)) {
    const style = getComputedStyle(grid);
    kit.push(out, { rule: "gutter-square", el: grid, delta: px(style.columnGap) - px(style.rowGap), detail: `column ${style.columnGap} vs row ${style.rowGap}` });
  }
  // 工作台:指标行、主侧两栏、指标行与主区之间的纵向栈,三者同一个列缝(--ui-gap-lg)。
  document.querySelectorAll('[data-template="workbench"]').forEach((root) => {
    const kpiGrid = root.querySelector('[data-part="template-kpis"] [data-part="stat-grid-item"]')?.parentElement;
    // 有侧区时两栏是网格，量它的列缝;单栏时 template-columns 只是块容器(没有缝),改量主区纵向栈。
    const columnsBlock = root.querySelector('[data-part="template-columns"]');
    const columns =
      columnsBlock && getComputedStyle(columnsBlock).display.includes("grid")
        ? columnsBlock
        : root.querySelector('[data-part="template-columns"] > [data-part="template-main"]');
    const stack = root.querySelector('[data-part="template-body"] > [data-part="keep-previous-frame"]');
    const items = [kpiGrid, columns, stack].filter((el) => !!el && kit.visible(el));
    const gapOf = (el) => px(getComputedStyle(el).rowGap);
    kit.spread(out, "gutter-template", items.map((el) => ({ el, value: gapOf(el) })), "gap");
  });
  return out;
}

/**
 * 卡片栈间距:同一父节点里纵向相邻的两个在流内「表面」(卡片 / 提示条 / 空状态,或装着它们的包装层)之间的间距不得小于期望值。
 * 期望值依次取:父节点是纵向 flex / grid 且 `row-gap` > 0 时取它;库的外边距栈(`.ui-stack-lg` / `.ui-stack(-md)` / `.ui-stack-sm`)取该档自己的行距变量;
 * 其它块容器取两盒之间的外边距(上面盒的 `margin-bottom` 与下面盒的 `margin-top` 取大;宿主用 `space-y-*` / `mt-*` 做的外边距栈,含反向排列,以它为准);都没有才取根节点上的 `--ui-gap-lg`(读不到按 16)。
 * 只报「比期望小」的(0 间距的粘连卡片);更大的是宿主有意加的,不报。去外观的卡片(`data-surface="plain"`)不算表面。
 * 不看:卡片网格(`data-part="card-grid"`)、横向排列的行(flex row / inline)、卡片内部(卡套卡归 `card-in-card`)、并排的(下一个的上缘在上一个下缘之上)。
 */
export function auditCardStackGapsInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const SURFACE = '[data-part="card"]:not([data-surface="plain"]),[data-empty-state-kind],[data-part="notice-accent"]';
  const CARD = '[data-part="card"]:not([data-surface="plain"]),[data-part="panel"]';
  const px = (value) => {
    const n = Number.parseFloat(value);
    return Number.isFinite(n) ? n : 0;
  };
  const rootGap = px(getComputedStyle(document.documentElement).getPropertyValue("--ui-gap-lg")) || 16;
  const isSurface = (el) => el.matches(SURFACE) || el.querySelector(SURFACE) !== null;
  /** 在流内的盒:`display: contents` 的包装层换成它的子元素;绝对 / 固定定位与不可见的不算。 */
  const flowBoxes = (parent) =>
    Array.from(parent.children).flatMap((child) => {
      const style = getComputedStyle(child);
      if (style.display === "contents") return flowBoxes(child);
      return kit.visible(child) && !/absolute|fixed/.test(style.position) ? [child] : [];
    });
  const STACKS = [
    [".ui-stack-lg", "--ui-gap-lg"],
    [".ui-stack-sm", "--ui-gap-sm"],
    [".ui-stack,.ui-stack-md", "--ui-gap-md"],
  ];
  /** 纵向排列的父节点才比;返回期望间距(`null` = 不适用,`"margin"` = 块容器里以两盒之间的外边距为准)。 */
  const expectedOf = (parent) => {
    const style = getComputedStyle(parent);
    const flex = /flex/.test(style.display);
    if (parent.matches('[data-part="card-grid"]') || (flex && !/column/.test(style.flexDirection)) || /inline/.test(style.display)) return null;
    const rowGap = flex || /grid/.test(style.display) ? px(style.rowGap) : 0;
    if (rowGap > 0) return rowGap;
    const stack = STACKS.find(([selector]) => parent.matches(selector));
    return stack ? px(style.getPropertyValue(stack[1])) || rootGap : "margin";
  };
  /** 视觉上在上 / 在下的两个盒(反向排列 `flex-col-reverse` 时与源码顺序相反);并排或重叠返回 null。 */
  const orderedPair = (a, b) => {
    const [ra, rb] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
    if (rb.top >= ra.bottom - kit.tolerance) return { upper: a, lower: b, gap: rb.top - ra.bottom };
    if (ra.top >= rb.bottom - kit.tolerance) return { upper: b, lower: a, gap: ra.top - rb.bottom };
    return null;
  };
  /** 外边距栈的间距 = 上面盒的下外边距与下面盒的上外边距(Tailwind 4 的 `space-y-*` 把间距放在上一个盒的 margin-block-end 上,反向时放在上外边距上)。 */
  const marginGap = (upper, lower) => Math.max(px(getComputedStyle(upper).marginBottom), px(getComputedStyle(lower).marginTop)) || rootGap;
  const checkPair = (first, second, expected) => {
    const pair = orderedPair(first, second);
    if (!pair || !isSurface(first) || !isSurface(second)) return;
    const want = expected === "margin" ? marginGap(pair.upper, pair.lower) : expected;
    kit.push(out, { rule: "card-stack-gap", el: pair.lower, delta: Math.max(0, want - pair.gap), detail: `gap ${pair.gap.toFixed(1)}px vs stack gap ${want.toFixed(1)}px` });
  };
  const checkParent = (parent) => {
    if (!kit.visible(parent) || parent.closest(CARD)) return;
    const expected = expectedOf(parent);
    if (expected === null) return;
    const boxes = flowBoxes(parent);
    boxes.slice(1).forEach((next, i) => checkPair(boxes[i], next, expected));
  };
  const parents = new Set();
  document.querySelectorAll(SURFACE).forEach((el) => {
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) parents.add(n);
  });
  parents.forEach(checkParent);
  return out;
}

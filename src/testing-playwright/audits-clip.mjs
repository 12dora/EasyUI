/**
 * 裁剪 / 垂直居中 / 紧凑间距类不变量(0.50.0;依赖 `installKit`):
 * 1. `control-clipped`:控件被削掉一截 ——
 *    a) 祖先的 `overflow-x: hidden | clip` 把控件的边框盒左 / 右裁掉 1px 以上(`clip` 计入 `overflow-clip-margin`);
 *       可横向滚动的祖先(`auto | scroll`)不算裁剪(滚一下够得着),但滚动口里看得见的那一段仍要过更外层的裁剪;整个在裁剪盒 / 滚动口之外的控件(轮播、收起的面板、滚走的内容)不算;
 *    b) 筛选控件行(`filter-controls`)里的控件在自己里面横向滚动(分段切换的选项行、直接子节点),而它独占一行本来放得下:
 *       被旁边的控件挤窄了,应当整个换行。控件本身比整行还宽时封顶到行宽、滚选项行是支持的做法,不报。
 *    量的控件:分段轨道、antd 日期框 / 选择框 / 数字框 / 带前后缀输入框、带 `data-size` 的原生输入与下拉、筛选开关芯片、筛选控件行的直接子节点。
 *    表格单元格里的控件归 `table-cell-clipped-control`,这里不量。
 * 2. `control-text-vertical`:antd 日期框 / 数字框输入、单选 Select 已选值或占位、带 `data-size` 的原生输入,显示文字的字形中线
 *    与控件盒中线相差 2px 以上。字形中线 = 文字行盒中线 +(字体上伸 − 下伸)/ 2 −(字形上沿 − 下沿)/ 2,字体度量用 canvas 按计算字体量;
 *    拿不到度量时只比行盒中线(结构性偏移照样报)。密码框与其它密文输入(autocomplete 为密码 / 验证码 / 卡号、`data-secret`)不量,值不读取、不进报告。
 * 3. `fact-grid-gap`:要素格(`data-part="fact-grid"`)相邻两行的间距不大于 `--ui-desc-row-gap` + 1px(卡片里的名值小格要紧凑)。
 * 4. `stat-footer-bottom`:同一 `StatGrid` 行里,各指标卡页脚(`stat-card > footer`)的底边相同(页脚钉在卡片底部,不随数值行高低错开)。
 * 词表:segmented-track / segmented-scroller / filter-controls / filter-toggle-chip / fact-grid / stat-grid-item / stat-card / footer。
 */

/* ---------- 以下函数经 `page.evaluate` 序列化到浏览器执行:不得引用模块作用域里的任何东西 ---------- */

export function auditControlClippingInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const rule = "control-clipped";
  const EPS = 1;
  const CONTROLS = [
    '[data-part="segmented-track"]',
    ".ant-picker",
    ".ant-select",
    ".ant-input-number",
    ".ant-input-affix-wrapper",
    "input[data-size]",
    "select[data-size]",
    '[data-part="filter-toggle-chip"]',
    '[data-part="filter-controls"] > *',
  ].join(",");
  const px = (value) => Number.parseFloat(value) || 0;
  /** 祖先的横向裁剪盒(内边距盒;`clip` 再外扩 `overflow-clip-margin`)。 */
  const clipBoxOf = (ancestor, style) => {
    const rect = ancestor.getBoundingClientRect();
    // 计算值可能带参照盒关键字("content-box 4px"),只取长度。
    const margin = style.overflowX === "clip" ? px((style.overflowClipMargin ?? "").match(/-?[\d.]+px/)?.[0]) : 0;
    return { left: rect.left + px(style.borderLeftWidth) - margin, right: rect.right - px(style.borderRightWidth) + margin };
  };
  /**
   * 控件被哪一层祖先裁掉、裁了多少;没被裁返回 null。
   * 可横向滚动的祖先(`auto | scroll`)不算裁剪 —— 滚一下就够得着;但滚动口本身还会被更外层裁掉:
   * 把控件收到滚动口里看得见的那一段,继续往外查(整个滚出滚动口的不查)。
   */
  const clippedBy = (control) => {
    const full = control.getBoundingClientRect();
    const rect = { left: full.left, right: full.right };
    for (let node = control.parentElement; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (!/auto|scroll|hidden|clip/.test(style.overflowX)) continue;
      const box = clipBoxOf(node, style);
      if (rect.left >= box.right || rect.right <= box.left) return null;
      if (/auto|scroll/.test(style.overflowX)) {
        rect.left = Math.max(rect.left, box.left);
        rect.right = Math.min(rect.right, box.right);
        continue;
      }
      const cut = Math.max(rect.right - box.right, box.left - rect.left);
      if (cut > EPS) return { node, cut, side: rect.right - box.right >= box.left - rect.left ? "right" : "left" };
    }
    return null;
  };
  const flagged = new Set();
  /** 外层(筛选格的包装)已经报过时,里面的控件不重复报。 */
  const insideFlagged = (el) => Array.from(flagged).some((other) => other.contains(el));
  const auditClip = (control) => {
    if (insideFlagged(control)) return;
    // 控件壳里的东西(antd 选择框里的搜索输入等)是它的内部;单元格里的归表格审计。
    if (control.closest("td,th") || control.parentElement?.closest('.ant-select,.ant-picker,.ant-input-number,.ant-input-affix-wrapper,[data-part="segmented-track"]')) return;
    const hit = clippedBy(control);
    if (!hit) return;
    flagged.add(control);
    kit.report(out, { rule, el: control, delta: hit.cut, detail: `${hit.side} edge cut ${hit.cut.toFixed(1)}px by ${kit.label(hit.node)} (overflow-x: ${getComputedStyle(hit.node).overflowX})` });
  };
  Array.from(document.querySelectorAll(CONTROLS)).filter(kit.visible).forEach(auditClip);
  /** 控件行的可用宽(内容盒)。 */
  const rowWidthOf = (row) => {
    const s = getComputedStyle(row);
    return row.getBoundingClientRect().width - px(s.borderLeftWidth) - px(s.borderRightWidth) - px(s.paddingLeft) - px(s.paddingRight);
  };
  /**
   * 内容比可视宽多出多少。分段切换的选项行按选项本身量(首个选项左缘到最后一个选项右缘):粗指针下命中区(`::after`,至少 44px)
   * 伸出窄选项右侧的几像素计入 scrollWidth,却不是内容。其余滚动层(及没有选项的选项行)按 scrollWidth − clientWidth。
   */
  const overflowOf = (el) => {
    const first = el.matches('[data-part="segmented-scroller"]') ? el.firstElementChild : null;
    if (!first) return el.scrollWidth - el.clientWidth;
    return el.lastElementChild.getBoundingClientRect().right - first.getBoundingClientRect().left - el.getBoundingClientRect().width;
  };
  /**
   * 筛选控件在自己里面横向滚动 —— 只报「独占一行本来放得下」的:它是被旁边的控件挤窄的,应当整个换行。
   * 控件本身就比整行宽(手机上五段带计数的状态快筛)且已经占满整行时,封顶到行宽、滚选项行是库支持的做法,不报。
   */
  const auditSelfScroll = (el, owner, row) => {
    if (!kit.visible(el) || insideFlagged(owner) || !(el.clientWidth > 0)) return;
    if (el !== owner && !/auto|scroll|hidden|clip/.test(getComputedStyle(el).overflowX)) return;
    const over = overflowOf(el);
    if (!(over > EPS)) return;
    // 豁免只给「已经占满整行(差 1px 以内)仍放不下」的控件;本身比整行宽、却还被挤得比行窄的,照报(先让它独占一行)。
    const width = owner.getBoundingClientRect().width;
    const available = rowWidthOf(row);
    if (width + over > available + EPS && width >= available - EPS) return;
    kit.report(out, { rule, el: owner, delta: over, detail: `filter control scrolls inside itself: content ${Math.round(el.clientWidth + over)}px in ${el.clientWidth}px` });
  };
  document.querySelectorAll('[data-part="filter-controls"]').forEach((row) => {
    if (!kit.visible(row)) return;
    row.querySelectorAll('[data-part="segmented-scroller"]').forEach((scroller) => auditSelfScroll(scroller, scroller.closest('[data-part="segmented-toggle"]') ?? scroller, row));
    Array.from(row.children).forEach((cell) => {
      if (/auto|scroll/.test(getComputedStyle(cell).overflowX)) auditSelfScroll(cell, cell, row);
    });
  });
  return out;
}

export function auditControlTextVerticalInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const rule = "control-text-vertical";
  const LIMIT = 2;
  const px = (value) => Number.parseFloat(value) || 0;
  /** 字体与字形的上伸 / 下伸(canvas 按计算字体量);环境不支持时返回 null。 */
  const metricsOf = (el, text) => {
    kit.canvas ??= document.createElement("canvas");
    const ctx = kit.canvas.getContext?.("2d");
    if (!ctx) return null;
    const s = getComputedStyle(el);
    ctx.font = s.font || [s.fontStyle, s.fontWeight, s.fontSize, s.fontFamily].filter(Boolean).join(" ");
    const m = ctx.measureText(text);
    const values = [m.fontBoundingBoxAscent, m.fontBoundingBoxDescent, m.actualBoundingBoxAscent, m.actualBoundingBoxDescent];
    return values.every(Number.isFinite) ? { fontUp: values[0], fontDown: values[1], inkUp: values[2], inkDown: values[3] } : null;
  };
  /** 文字行盒(上沿 + 高)里字形的中线:内容区在行盒里居中,基线 = 行盒中线 +(上伸 − 下伸)/ 2。 */
  const inkCentre = (el, text, top, height) => {
    const line = top + height / 2;
    const m = metricsOf(el, text);
    return m ? line + (m.fontUp - m.fontDown) / 2 - (m.inkUp - m.inkDown) / 2 : line;
  };
  const clean = (text) => (text ?? "").replace(/\s+/g, " ").trim();
  const check = (control, el, text, top, height) => {
    if (!text || !(height > 0)) return;
    const box = control.getBoundingClientRect();
    const delta = inkCentre(el, text, top, height) - (box.top + box.height / 2);
    if (Math.abs(delta) <= LIMIT) return;
    kit.report(out, { rule, el: control, delta, detail: `text "${text}" sits ${Math.abs(delta).toFixed(1)}px ${delta < 0 ? "above" : "below"} the control centre (limit ${LIMIT}px)` });
  };
  /** 输入框:浏览器把文字行放在内容盒(去掉上下边框与内边距)的正中。 */
  // 只量明文的单行文字输入(与 `control-text-truncated` 同一份类型清单):密码框不在其中,它的值绝不读取、绝不进报告;
  // 再按 autocomplete(密码 / 一次性验证码 / 卡号)与 `data-secret` 兜一层,宿主把密文做成文本框时同样不碰。
  const TEXT_INPUTS = 'input:not([type]),input[type="text"],input[type="search"],input[type="email"],input[type="url"],input[type="tel"],input[type="number"]';
  const isSecret = (input) =>
    input.type === "password" || input.hasAttribute("data-secret") || /password|one-time-code|cc-/.test(input.getAttribute("autocomplete") ?? "");
  const checkInput = (input) => {
    if (!input.matches(TEXT_INPUTS) || isSecret(input)) return;
    const control = input.closest(".ant-picker,.ant-input-number") ?? input;
    if (!kit.visible(input) || !kit.visible(control)) return;
    const rect = input.getBoundingClientRect();
    const s = getComputedStyle(input);
    const top = rect.top + px(s.borderTopWidth) + px(s.paddingTop);
    const height = rect.height - px(s.borderTopWidth) - px(s.borderBottomWidth) - px(s.paddingTop) - px(s.paddingBottom);
    check(control, input, clean(input.value) || clean(input.getAttribute("placeholder")), top, height);
  };
  /** 单选 Select:已选值(带选项样式时量值层)或占位那一层的盒子就是文字行盒。 */
  const checkSelect = (select) => {
    if (!kit.visible(select)) return;
    const content = select.querySelector(".ant-select-content");
    const layer = content?.querySelector(".ant-select-content-value") ?? content?.querySelector(".ant-select-placeholder") ?? content;
    const text = clean(layer?.textContent);
    if (!layer || !text || !kit.visible(layer)) return;
    const rect = layer.getBoundingClientRect();
    check(select, layer, text, rect.top, rect.height);
  };
  document.querySelectorAll(".ant-picker-input > input,.ant-input-number input,input[data-size]").forEach(checkInput);
  document.querySelectorAll(".ant-select-single:not(.ant-select-customize)").forEach(checkSelect);
  return out;
}

export function auditFactGridGapsInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const rule = "fact-grid-gap";
  const SLACK = 1;
  /** `--ui-desc-row-gap` 的像素值:px / rem 直接换算,其余写法(calc 等)用一个临时节点量;没定义返回 null(不判)。 */
  const limitOf = (grid) => {
    const raw = getComputedStyle(grid).getPropertyValue("--ui-desc-row-gap").trim();
    if (!raw) return null;
    if (/^-?[\d.]+px$/.test(raw)) return Number.parseFloat(raw);
    if (/^-?[\d.]+rem$/.test(raw)) return Number.parseFloat(raw) * (Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);
    const probe = document.createElement("div");
    probe.style.cssText = "position:absolute;visibility:hidden;width:0;height:var(--ui-desc-row-gap)";
    grid.appendChild(probe);
    const height = probe.getBoundingClientRect().height;
    probe.remove();
    return height > 0 ? height : null;
  };
  /** 子节点按顶边分行(容差内算同一行),返回各行的 { top, bottom }。 */
  const rowsOf = (grid) => {
    const rows = [];
    const rects = Array.from(grid.children).filter(kit.visible).map((child) => child.getBoundingClientRect());
    for (const rect of rects.sort((a, b) => a.top - b.top)) {
      const row = rows.find((r) => Math.abs(r.top - rect.top) <= kit.tolerance);
      if (row) row.bottom = Math.max(row.bottom, rect.bottom);
      else rows.push({ top: rect.top, bottom: rect.bottom });
    }
    return rows;
  };
  document.querySelectorAll('[data-part="fact-grid"]').forEach((grid) => {
    const limit = kit.visible(grid) ? limitOf(grid) : null;
    if (limit === null) return;
    const rows = rowsOf(grid);
    let worst = 0;
    for (let i = 1; i < rows.length; i += 1) worst = Math.max(worst, rows[i].top - rows[i - 1].bottom);
    if (worst > limit + SLACK) kit.report(out, { rule, el: grid, delta: worst - limit, detail: `row gap ${worst.toFixed(1)}px vs --ui-desc-row-gap ${limit.toFixed(1)}px` });
  });
  return out;
}

export function auditStatFootersInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const rows = [];
  for (const item of Array.from(document.querySelectorAll('[data-part="stat-grid-item"]')).filter(kit.visible)) {
    const top = item.getBoundingClientRect().top;
    const row = rows.find((r) => r.parent === item.parentElement && Math.abs(r.top - top) <= kit.tolerance);
    if (row) row.items.push(item);
    else rows.push({ parent: item.parentElement, top, items: [item] });
  }
  for (const row of rows) {
    // 只认 StatCard 自己的页脚(根节点的直接子节点);卡片里嵌的别的组件的 footer 不算。
    const footers = row.items.map((item) => item.querySelector('[data-part="stat-card"] > [data-part="footer"]')).filter((footer) => !!footer && kit.visible(footer));
    kit.spread(out, "stat-footer-bottom", footers.map((el) => ({ el, value: el.getBoundingClientRect().bottom })), "footer bottom");
  }
  return out;
}

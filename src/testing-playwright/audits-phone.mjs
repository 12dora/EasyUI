/**
 * 手机(390)专属几何巡检,和对齐不变量共用同一套度量工具(`window.__easyAlignKit`):
 * 1. `overflow-x`:body / 工具条 / 顶栏自己的 scrollWidth 不超过 clientWidth,且舞台里没有后代伸出视口(有意横向滚的表格、芯片行、被裁切的内容除外);
 * 2. `topbar-overflow`:顶栏(`TOPBAR_BARS`)与陈列站工具条不撑出视口,品牌 / 动作槽内容不溢出,企业动作只留得进顶栏;
 * 3. `expand-icon-centre`:展开箭头 / 占位与首行文字垂直居中 —— 表格形态(td 内)容差 1px,卡片形态(标题行,箭头带 mt-0.5)容差 2px;
 * 4. `card-child-indent`:展开后的子卡片 `data-depth` ≥ 1,按缩进逐级右移且不超出视口。
 *
 * 其中 3 在所有视口都跑(1440 看表格、390 看卡片),1 / 2 / 4 只在手机视口跑。
 */

/**
 * 顶栏类横条的统一选择器:库 `<Topbar>`(`data-part="topbar"`)、宿主自绘的顶栏(标 `data-align-role="topbar"` 主动纳入)、陈列站工具条。
 * 页头 / 详情头即使带 `data-test-id` 也不算顶栏。审计函数在浏览器里执行、不能引用模块作用域,所以各函数内联同一字面量作 `opts.bars` 的默认值。
 */
export const TOPBAR_BARS = '[data-part="topbar"], [data-align-role="topbar"], [data-part="gallery-toolbar"]';

/* ---------- 以下函数经 `page.evaluate` 序列化到浏览器执行:不得引用模块作用域里的任何东西 ---------- */

/**
 * 横向溢出,两层:
 * 1. 容器自己:body / 陈列站工具条 / 顶栏根的 scrollWidth 不超过 clientWidth;
 * 2. 看得见的溢出:舞台与页面里任何后代的 border-box 右缘不越过视口(+1px)。
 *    ListRow 的 CollapseReveal 用 `-mx-2` 往父级内边距里出血 8px 给焦点环留位,不会真的伸出视口,所以不比较 scrollWidth。
 *    有意横向滚的容器(表格、芯片行、overflow-x: auto|scroll)、被裁切的祖先(overflow hidden|clip)、
 *    固定定位元素(抽屉 / 弹层)里面的内容不算;只报最外层的越界元素。
 */
export function auditOverflowXInPage(opts) {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  // 默认值与 TOPBAR_BARS 同字面量(浏览器里读不到模块常量;单测守住两者一致)。
  const barsSelector = opts?.bars ?? '[data-part="topbar"], [data-align-role="topbar"], [data-part="gallery-toolbar"]';
  const SCROLLERS = '.eui-table, .ant-table-content, .ant-table-body, [data-part="filter-chips"]';
  const STAGE = '[data-test-id="gallery-stage"]';
  const out = [];
  const viewportWidth = document.documentElement.clientWidth;
  const rightOf = (el) => el.getBoundingClientRect().right;
  const overflows = (el) => rightOf(el) - viewportWidth > kit.tolerance;

  // 挡住后代的祖先:滚动容器、裁切容器、固定定位;按元素缓存,沿父链只算一次。到舞台为止,
  // 舞台之外的外壳不参与判断,免得外壳一个 overflow 把整页审计变成空转。
  const blocking = new Map();
  const blocksOwn = (el) => {
    const style = getComputedStyle(el);
    return el.matches(SCROLLERS) || /auto|scroll|hidden|clip/.test(style.overflowX) || style.position === "fixed";
  };
  const isBlocking = (el) => {
    if (!el || el === document.body) return false;
    const cached = blocking.get(el);
    if (cached !== undefined) return cached;
    const result = blocksOwn(el) || (!el.matches(STAGE) && isBlocking(el.parentElement));
    blocking.set(el, result);
    return result;
  };

  const auditContainers = () => {
    for (const selector of ["body", barsSelector]) {
      for (const el of Array.from(document.querySelectorAll(selector)).filter(kit.visible)) {
        if (el.closest(SCROLLERS)) continue;
        const delta = el.scrollWidth - el.clientWidth;
        kit.push(out, { rule: "overflow-x", el, delta, detail: `scrollWidth ${el.scrollWidth} > clientWidth ${el.clientWidth}` });
      }
    }
  };
  /** 只报最外层:自己越界、父级(可见时)没越界,且不在被挡住的祖先里。 */
  const isOutermostOverflow = (el) => {
    const parent = el.parentElement;
    if (!kit.visible(el) || getComputedStyle(el).position === "fixed" || isBlocking(parent)) return false;
    return overflows(el) && !(parent && kit.visible(parent) && overflows(parent));
  };
  const auditDescendants = () => {
    const inside = Array.from(document.querySelectorAll(`${STAGE} *, [data-gallery-page] *`));
    for (const el of inside.filter(isOutermostOverflow)) {
      const right = rightOf(el);
      kit.push(out, { rule: "overflow-x", el, delta: right - viewportWidth, detail: `right ${right.toFixed(1)} > viewport ${viewportWidth}` });
    }
  };
  auditContainers();
  auditDescendants();
  return out;
}

/** 顶栏 / 工具条本身:内容不撑出自己,右缘不越过视口。 */
export function auditTopbarBarsInPage(opts) {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  // 默认值与 TOPBAR_BARS 同字面量(浏览器里读不到模块常量;单测守住两者一致)。
  const barsSelector = opts?.bars ?? '[data-part="topbar"], [data-align-role="topbar"], [data-part="gallery-toolbar"]';
  const out = [];
  const viewportWidth = document.documentElement.clientWidth;
  const bars = Array.from(document.querySelectorAll(barsSelector)).filter(kit.visible);
  for (const bar of bars) {
    kit.push(out, {
      rule: "topbar-overflow",
      el: bar,
      delta: bar.scrollWidth - bar.clientWidth,
      detail: `scrollWidth ${bar.scrollWidth} > clientWidth ${bar.clientWidth}`,
    });
    const right = bar.getBoundingClientRect().right;
    kit.push(out, { rule: "topbar-overflow", el: bar, delta: Math.max(0, right - viewportWidth), detail: `right ${right.toFixed(1)} > viewport ${viewportWidth}` });
  }
  return out;
}

/**
 * 顶栏的品牌 / 动作槽(`data-part="topbar-brand"` / `"topbar-actions"`;旧标记回退到 `<testId>-brand` / `<testId>-actions`)
 * 与企业顶栏动作:内容放得进槽,也放得进顶栏。
 */
export function auditTopbarSlotsInPage(opts) {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  // 默认值与 TOPBAR_BARS 同字面量(浏览器里读不到模块常量;单测守住两者一致)。
  const barsSelector = opts?.bars ?? '[data-part="topbar"], [data-align-role="topbar"], [data-part="gallery-toolbar"]';
  const out = [];
  // 溢出按后代元素的矩形量,不用 scrollWidth:粗指针下 `easy-hit` 的 ::after 命中区(44px)是绝对定位的伪元素,
  // 会计入 scrollWidth 却看不见;伪元素不在 DOM 里,元素矩形天然不含它。
  const auditSlot = (slot) => {
    if (!slot || !kit.visible(slot)) return;
    const limit = slot.getBoundingClientRect().right;
    const items = Array.from(slot.querySelectorAll("*")).filter(kit.visible);
    const right = Math.max(limit, ...items.map((el) => el.getBoundingClientRect().right));
    kit.push(out, { rule: "topbar-overflow", el: slot, delta: right - limit, detail: `slot content right ${right.toFixed(1)} > slot right ${limit.toFixed(1)}` });
  };
  const slotOf = (bar, part, suffix) => {
    const id = bar.getAttribute("data-test-id");
    return bar.querySelector(part) ?? (id ? bar.querySelector(`[data-test-id="${id}-${suffix}"]`) : null);
  };
  document.querySelectorAll(barsSelector).forEach((bar) => {
    auditSlot(slotOf(bar, '[data-part="topbar-brand"]', "brand"));
    auditSlot(slotOf(bar, '[data-part="topbar-actions"]', "actions"));
  });
  const actions = Array.from(document.querySelectorAll('[data-test-id="admin-topbar-actions"][data-placement="topbar"]')).filter(kit.visible);
  for (const group of actions) {
    const limit = (group.closest("header") ?? document.documentElement).getBoundingClientRect().right;
    for (const item of Array.from(group.children).filter(kit.visible)) {
      const right = item.getBoundingClientRect().right;
      kit.push(out, { rule: "topbar-overflow", el: item, delta: Math.max(0, right - limit), detail: `action right ${right.toFixed(1)} > topbar ${limit.toFixed(1)}` });
    }
  }
  return out;
}

/**
 * 展开箭头 / 占位与首行文字垂直居中。
 * 表格形态:箭头在 td 里,对照首列内容容器 `expand-cell-content`(展开列版式则对照下一格);
 * 卡片形态:箭头在标题行里,对照同行的标题块(`min-w-0`)。首行中心取首个非空文本节点的真实行盒矩形(无文字才按行高推算)。
 */
export function auditExpandIconsInPage(opts) {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const referenceOf = (icon) => {
    const cell = icon.closest("td");
    if (cell) {
      const ref = cell.querySelector('[data-part="expand-cell-content"]') ?? cell.nextElementSibling;
      return ref ? { ref, card: false } : null;
    }
    const title = Array.from(icon.parentElement?.children ?? []).find((c) => c !== icon && c.classList.contains("min-w-0"));
    return title ? { ref: title, card: true } : null;
  };
  // 首行文字的真实行盒中心:对第一个非空文本节点取 Range 矩形(单元格里的文字可能被 vertical-align 压到中间,
  // 用「内容盒顶 + 行高 / 2」推算会偏);没有文字(纯图标 / 控件)才退回按计算样式推算。
  const firstLineCentre = (el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const host = node.parentElement;
      if (!node.textContent?.trim() || !host || !kit.visible(host)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const line = Array.from(range.getClientRects()).find((r) => r.height > 0);
      if (line) return line.top + line.height / 2;
    }
    const style = getComputedStyle(el);
    const lineHeight = Number.parseFloat(style.lineHeight) || 20;
    return el.getBoundingClientRect().top + el.clientTop + (Number.parseFloat(style.paddingTop) || 0) + lineHeight / 2;
  };
  const icons = Array.from(document.querySelectorAll('[data-part="expand-toggle"], [data-part="expand-placeholder"]')).filter(kit.visible);
  for (const icon of icons) {
    const target = referenceOf(icon);
    if (!target) continue;
    const box = icon.getBoundingClientRect();
    const delta = box.top + box.height / 2 - firstLineCentre(target.ref);
    if (target.card && Math.abs(delta) <= opts.cardTolerance) continue;
    const form = target.card ? "card" : "table";
    kit.push(out, { rule: "expand-icon-centre", el: icon, delta, detail: `${form} icon centre vs first-line centre` });
  }
  return out;
}

/**
 * 展开后的子卡片:`data-child="true"` ⇒ `data-depth` 是 ≥ 1 的整数;`card-children` 的 paddingLeft 等于缩进,
 * 子卡片比父卡片右移恰好这么多;缩进后右缘仍在视口内。不比较子卡片「看起来」是否不同(那是宿主 `cardClassName` 的事)。
 */
export function auditCardChildrenInPage(opts) {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const rule = "card-child-indent";
  const out = [];
  const viewportWidth = document.documentElement.clientWidth;
  for (const card of Array.from(document.querySelectorAll('[data-child="true"]')).filter(kit.visible)) {
    const depth = Number(card.getAttribute("data-depth"));
    if (!Number.isInteger(depth) || depth < 1) {
      kit.report(out, { rule, el: card, delta: 1, detail: `data-child card has data-depth=${card.getAttribute("data-depth")}, expected integer >= 1` });
    }
    const right = card.getBoundingClientRect().right;
    kit.push(out, { rule, el: card, delta: Math.max(0, right - viewportWidth), detail: `card right ${right.toFixed(1)} > viewport ${viewportWidth}` });
  }
  for (const wrapper of Array.from(document.querySelectorAll('[data-part="card-children"]')).filter(kit.visible)) {
    const padding = Number.parseFloat(getComputedStyle(wrapper).paddingLeft) || 0;
    kit.push(out, { rule, el: wrapper, delta: padding - opts.indent, detail: `paddingLeft ${padding} vs indent ${opts.indent}` });
    const parent = wrapper.previousElementSibling;
    const child = wrapper.querySelector('[data-child="true"]');
    if (!parent || !child) continue;
    const shift = child.getBoundingClientRect().left - parent.getBoundingClientRect().left;
    kit.push(out, { rule, el: child, delta: shift - padding, detail: `child shifted ${shift.toFixed(1)} vs paddingLeft ${padding}` });
  }
  return out;
}

/** 陈列站「手机顶栏让位」夹具的 Topbar testId(logo + 「示例 CRM」+ 紧凑演示身份 + 铃铛 + 头像)。 */
export const PHONE_FIT_TOPBAR_ID = "phone-fit-topbar";

/**
 * 顶栏让位:品牌标题(品牌槽内 `[data-test-id$="-title"]`,有短名时手机上是 `-short-title`)不截断(scrollWidth ≤ clientWidth);
 * 动作槽里每个按钮不被裁切、每个按钮 / 下拉框右缘不越过顶栏。自带度量,不依赖 `installKit`,宿主可对任意顶栏单独调用。
 * 看不见的标题(display: none、sr-only 的 1px 盒)不参与;一个可见标题都没有也算违规,免得夹具改坏后空过。
 */
export function auditTopbarFitInPage(testId) {
  const out = [];
  const header = document.querySelector(`header[data-test-id="${testId}"]`);
  if (!header) return [{ rule: "topbar-fit", selector: `header[data-test-id="${testId}"]`, delta: 1, detail: "topbar not found" }];
  const shown = (el) => {
    const style = getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden" && !el.closest(".sr-only");
  };
  const brand = header.querySelector(`[data-test-id="${testId}-brand"]`);
  const titles = Array.from(brand?.querySelectorAll('[data-test-id$="-title"]') ?? []).filter(shown);
  if (titles.length === 0) out.push({ rule: "topbar-fit", selector: `${testId}-brand`, delta: 1, detail: "no visible brand title" });
  for (const title of titles) {
    const delta = title.scrollWidth - title.clientWidth;
    if (delta > 0) out.push({ rule: "topbar-fit", selector: title.getAttribute("data-test-id") ?? "title", delta, detail: `brand title truncated: scrollWidth ${title.scrollWidth} > clientWidth ${title.clientWidth}` });
  }
  const limit = header.getBoundingClientRect().right;
  const actions = header.querySelector(`[data-test-id="${testId}-actions"]`);
  Array.from(actions?.querySelectorAll("button, select") ?? []).filter(shown).forEach((item, index) => {
    const selector = `${testId}-actions ${item.tagName.toLowerCase()}[${index}]`;
    const clipped = item.scrollWidth - item.clientWidth;
    if (item.tagName === "BUTTON" && clipped > 0) out.push({ rule: "topbar-fit", selector, delta: clipped, detail: `clipped: scrollWidth ${item.scrollWidth} > clientWidth ${item.clientWidth}` });
    const right = item.getBoundingClientRect().right;
    if (right - limit > 1) out.push({ rule: "topbar-fit", selector, delta: right - limit, detail: `right ${right.toFixed(1)} > topbar ${limit.toFixed(1)}` });
  });
  return out;
}

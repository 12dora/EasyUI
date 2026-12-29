/**
 * 表单类不变量(续,0.39.0;依赖 `installKit`):
 * 1. `repeatable-row-align`:RepeatableRows 一行里(`[data-part="repeatable-rows-fields"]` 内顶边相同的格子 = 同一视觉行),
 *    各格主控件(输入框 / 选择 / 日期 / 数字 / 实体选择的最外层根)的顶边相差 ≤ 容差 —— 行内混用带空标签带的 Field 与裸控件、
 *    无标签列没垫标签、提示把控件往下顶,都会让同一行的输入框高低不齐。叠成单列时每格自成一行,不比较。
 * 2. `section-title-redundant`:FormSection 的标题与段内唯一字段的标签相同,或与所在抽屉 / 对话框的标题相同 ——
 *    标题是多余的一层,去掉标题(FormSection 可不写 `title`)或改成概括这一组的名字。
 * 词表:repeatable-rows-fields / repeatable-rows-cell / form-section / field / field-label / required-mark / required-text。
 */

/* ---------- 以下函数经 `page.evaluate` 序列化到浏览器执行:不得引用模块作用域里的任何东西 ---------- */

/** RepeatableRows 同一视觉行的主控件顶边相同。 */
export function auditRepeatableRowAlignInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const rule = "repeatable-row-align";
  const CONTROL =
    'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]),select,textarea,[role="combobox"],' +
    ".ant-select,.ant-picker,.ant-input-number,.ant-input-affix-wrapper,.ant-input-group-wrapper,.ant-input-number-group-wrapper,.ant-cascader";
  /**
   * 格子的主控件:格子本身就是控件(无列标签时行内容直接是行网格的子节点,如裸 `<input>` / antd 壳)时取它;
   * 否则取第一个可见主控件,再往上走到格子(含)为止最外层的控件根(antd 壳包着的 input 取壳)。
   */
  const controlOf = (cell) => {
    if (cell.matches(CONTROL)) return cell;
    const first = Array.from(cell.querySelectorAll(CONTROL)).find(kit.visible);
    if (!first) return null;
    let root = first;
    for (let node = first.parentElement; node; node = node === cell ? null : node.parentElement) {
      if (node.matches(CONTROL) && kit.visible(node)) root = node;
    }
    return root;
  };
  /** 行网格的格子:直接子元素(`display: contents` 层往里展开),空格子与不可见的不算。 */
  const cellsOf = (fields) => {
    const cells = [];
    const visit = (el) => {
      for (const child of Array.from(el.children)) {
        if (getComputedStyle(child).display === "contents") visit(child);
        else if (kit.visible(child) && child.getAttribute("data-empty") !== "true") cells.push(child);
      }
    };
    visit(fields);
    return cells;
  };
  for (const fields of Array.from(document.querySelectorAll('[data-part="repeatable-rows-fields"]')).filter(kit.visible)) {
    const lines = [];
    for (const cell of cellsOf(fields)) {
      const control = controlOf(cell);
      if (!control) continue;
      const top = cell.getBoundingClientRect().top;
      const line = lines.find((l) => Math.abs(l.top - top) <= kit.tolerance);
      const item = { el: control, value: control.getBoundingClientRect().top };
      if (line) line.items.push(item);
      else lines.push({ top, items: [item] });
    }
    lines.forEach((line) => kit.spread(out, rule, line.items, "control top"));
  }
  return out;
}

/** FormSection 标题与段内唯一字段的标签、或所在浮层的标题相同。 */
export function auditSectionTitleRedundantInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const rule = "section-title-redundant";
  /** 可见文字:去掉必填星号、读屏专用文字与空白。 */
  const textOf = (el) => {
    if (!el) return "";
    const clone = el.cloneNode(true);
    clone.querySelectorAll('[data-part="required-mark"],[data-part="required-text"],.sr-only').forEach((node) => node.remove());
    return (clone.textContent ?? "").replace(/\s+/g, "").trim();
  };
  const dialogTitleOf = (section) => {
    const dialog = section.closest('[role="dialog"]');
    const id = dialog?.getAttribute("aria-labelledby");
    return id ? textOf(document.getElementById(id)) : "";
  };
  for (const section of Array.from(document.querySelectorAll('[data-part="form-section"]')).filter(kit.visible)) {
    const heading = Array.from(section.querySelectorAll("h3")).find((h) => h.closest('[data-part="form-section"]') === section);
    const title = textOf(heading);
    if (!title) continue;
    const fields = Array.from(section.querySelectorAll('[data-part="field"]')).filter((f) => kit.visible(f) && f.closest('[data-part="form-section"]') === section && !f.parentElement?.closest('[data-part="field"]'));
    const only = fields.length === 1 ? textOf(fields[0].querySelector('[data-part="field-label"]')) : "";
    const dialogTitle = dialogTitleOf(section);
    if (only && only === title) {
      kit.report(out, { rule, el: heading, delta: 1, detail: `section title "${title}" repeats its only field's label; drop the title` });
    } else if (dialogTitle && dialogTitle === title) {
      kit.report(out, { rule, el: heading, delta: 1, detail: `section title "${title}" repeats the dialog title; drop the title` });
    }
  }
  return out;
}

/**
 * 块标题带:画分隔线的块标题(`BlockHeader` 的 form-section / section / card 三种 part)里,标题离自己的分隔线
 * 不得比离上方相邻块更远 —— 否则标题读起来属于上面那一块。
 * below = 分隔线上沿 − 标题元素(`${part}-title`)下沿;above = 标题元素上沿 − 所属块(section / card 根)的上一个可见流内兄弟的下沿。
 * 所属块是第一个孩子、上一个兄弟不在正上方(横向不相交 / 纵向重叠)时不量;below > above + 1 报,detail 带两个数。
 * 有说明行时 below 从标题带最后一行(说明)下沿量;操作换到第二行(标题行比标题组高)的标题带不量。
 * 标题带按 `BlockHeader` 根上的 `data-block-header` 找,标题按 `data-block-title`(三种块共用一个约定,不逐个列部件名)。
 */
export function auditBlockTitleGapsInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const HEADERS = "[data-block-header]";
  const OWNERS = '[data-part="form-section"],[data-part="section"],[data-part="card"]';
  const rectOf = (el) => el.getBoundingClientRect();
  /** 标题带自己的某个部件(不取嵌套在操作槽里的别的块标题带)。 */
  const own = (header, selector) => Array.from(header.querySelectorAll(selector)).find((el) => el.closest(HEADERS) === header);
  /** 上一个可见、在流内的兄弟。 */
  const flowPrevious = (el) => {
    let prev = el.previousElementSibling;
    while (prev && (!kit.visible(prev) || /absolute|fixed/.test(getComputedStyle(prev).position))) prev = prev.previousElementSibling;
    return prev;
  };
  /** 所属块:最近的 section / card 根;`surface="card"` 的 FormSection 里卡片是分区根的直接孩子,上方的邻居按分区根找。 */
  const ownerOf = (header) => {
    const found = header.parentElement?.closest(OWNERS);
    const wrapped = found?.matches('[data-part="card"]') && found.parentElement?.matches('[data-part="form-section"]');
    return wrapped ? found.parentElement : found;
  };
  /** 正上方相邻块的下沿;没有(首个孩子 / 不在正上方)返回 null。 */
  const aboveBottom = (owner) => {
    const prev = owner ? flowPrevious(owner) : null;
    if (!prev) return null;
    const a = rectOf(prev);
    const b = rectOf(owner);
    const stacked = a.bottom <= b.top + kit.tolerance && a.left < b.right - kit.tolerance && a.right > b.left + kit.tolerance;
    return stacked ? a.bottom : null;
  };
  /** 标题带里分隔线之上最后一行的下沿;操作换行(标题行比标题组高)返回 null。 */
  const lastRowBottom = (header, title) => {
    const name = (header.getAttribute("data-part") ?? "").replace(/-header$/, "");
    const row = own(header, `[data-part="${name}-row"]`);
    const heading = own(header, `[data-part="${name}-heading"]`);
    if (row && heading && rectOf(row).height > rectOf(heading).height + kit.tolerance) return null;
    return rectOf(own(header, `[data-part="${name}-description"]`) ?? title).bottom;
  };
  /** 一条带分隔线的标题带的两段距离;不该量的返回 null。 */
  const gapsOf = (header) => {
    const borderWidth = Number.parseFloat(getComputedStyle(header).borderBottomWidth) || 0;
    const title = own(header, "[data-block-title]");
    if (!(borderWidth > 0) || !title || !kit.visible(title)) return null;
    const top = aboveBottom(ownerOf(header));
    const bottom = top === null ? null : lastRowBottom(header, title);
    if (bottom === null) return null;
    return { title, above: rectOf(title).top - top, below: rectOf(header).bottom - borderWidth - bottom };
  };
  for (const header of Array.from(document.querySelectorAll(HEADERS)).filter(kit.visible)) {
    const gaps = gapsOf(header);
    if (!gaps || gaps.below <= gaps.above + 1) continue;
    const detail = `title sits ${gaps.below.toFixed(1)}px above its own divider but ${gaps.above.toFixed(1)}px below the block above it; the title must be closer to its own divider (header padding follows --ui-card-header-pb; no extra pb-* / mb-* on the header, no mt-0 on the block)`;
    kit.report(out, { rule: "block-title-gap", el: gaps.title, delta: gaps.below - gaps.above, detail });
  }
  return out;
}

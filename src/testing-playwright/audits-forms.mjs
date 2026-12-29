/**
 * 表单类不变量(等宽列几何;依赖 `installKit` + `installFormKit`):
 * 1. `form-grid-lines`:FormGrid / ToggleGrid 等列线网格(根上带 `--form-col` / `--form-gap`)里,每个格子的左缘落在列线
 *    x0 + k·(T+G) 上,宽度是整列宽 n·T+(n−1)·G 或整行;T 是列宽:解析得到 grid-template-columns 时取解析后的列宽(等分拉伸)、
 *    列数须等于 floor((W+G)/(C+G)),读不出时 T = C;声明了跨度(`data-form-span="1"|"2"`)的格子不得宽过跨度(不被拉长);
 *    容器窄于 30rem(手机)时每个格子整行;
 * 2. `field-row-align`:标签带起在同一行的字段,控件槽(`data-part="field-control"`)顶边与底边都相同;
 *    库栅格里可见的空标签带(`field-label-band`)所在视觉行必须有显示上方标签的格子,否则空带白占一行高;
 * 3. `field-label-truncated`:字段标签被截断(scrollWidth > clientWidth);
 * 4. `field-label-unit`:标签以括号单位结尾(「（毫秒）」「(%)」「（占…%）」…),单位应放 `unit` 后缀 / hint;
 * 5. `toggle-list-wide`:≥ 4 个兄弟行、每行唯一的可交互控件是行尾一个开关、行宽 > 40rem —— 应改用 ToggleGrid 多栏;
 * 6. `field-start-control`:标签在左(`data-label-placement="start"`)的字段,控件列窄于 6.5rem(`FIELD_START_CONTROL_MIN_REM`)
 *    或控件溢出控件列 —— 字段宽没算上标签列(库内 start 字段整行;宿主手排时同样要留够)。
 * 7. `field-action-gap`(0.51.1 起只量动作行;0.87 扩成按钮 / 链接行):字段 / 表单栅格 / 表单分区正下方、在流内的下一个可见兄弟是动作行(`data-part="action-row"`)
 *    或按钮 / 链接行(自己是或含 `button` / `[role=button]` / `a[href]` / `[data-part=button]`,开关 `role=switch` 与复选框不算;含字段 / 栅格 / 分区的包装、页脚里的不量),
 *    纵向间距不得小于分组间距(运行时读 `--ui-gap-lg`,读不到按 8px;同列重叠同样报)—— 输入框不和「取消 / 保存」贴在一起。
 * 词表:form-grid / form-grid-body / form-section-grid-body / form-layout-body / toggle-grid / form-grid-item / field / field-label /
 * field-label-band / field-control / action-row / toggle-grid-cell(名称取其中的 <label>);宿主自绘的列线网格标 `data-form-grid` 并在根上设 `--form-col` / `--form-gap`。
 */

/* ---------- 以下函数经 `page.evaluate` 序列化到浏览器执行:不得引用模块作用域里的任何东西 ---------- */

/** 在 `installKit` 之后调用:挂上 `AlignKit.forms`(列线几何 + 字段分行工具)。 */
export function installFormKit() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const GRIDS =
    '[data-part="form-grid"],[data-part="form-grid-body"],[data-part="form-section-grid-body"],[data-part="form-layout-body"],[data-part="toggle-grid"],[data-form-grid]';
  const PHONE_REM = 30;
  const px = (value) => {
    const n = Number.parseFloat(value);
    return Number.isFinite(n) ? n : 0;
  };
  const remPx = () => px(getComputedStyle(document.documentElement).fontSize) || 16;
  /** 自定义属性的像素值:px / rem 直接换算,其余(calc 等)放一个不可见探针量宽度;未设置返回 null。 */
  const lengthVar = (el, name) => {
    const raw = (getComputedStyle(el).getPropertyValue?.(name) ?? "").trim();
    if (!raw) return null;
    const m = /^(-?[\d.]+)(px|rem)$/.exec(raw);
    if (m) return m[2] === "rem" ? Number(m[1]) * remPx() : Number(m[1]);
    const probe = document.createElement("div");
    probe.style.cssText = `position:absolute;visibility:hidden;height:0;width:var(${name});`;
    el.appendChild(probe);
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    return width > 0 ? width : null;
  };
  const WRAPPERS = '[data-part="form-grid"],[data-part="toggle-grid"],[data-form-grid]';
  const isGrid = (el) => /grid/.test(getComputedStyle(el).display);
  /**
   * 命中的根本身是网格就量它;FormGrid / ToggleGrid / `[data-form-grid]` 的根若是容器查询包装层(`@container`,block),
   * 量它的直接网格子元素。分区 / 表单主体不往下找:里面别的网格(名值清单等)不是列线网格。
   */
  const gridRoots = () => {
    const found = new Set();
    for (const root of Array.from(document.querySelectorAll(GRIDS)).filter(kit.visible)) {
      if (isGrid(root)) found.add(root);
      else if (root.matches(WRAPPERS)) Array.from(root.children).filter(isGrid).forEach((child) => found.add(child));
    }
    return Array.from(found).filter(kit.visible);
  };
  /**
   * 网格的内容盒、列最小宽与实际列宽;没有 `--form-col` 时 `unit` 为 null(手写列,绕过了列线机制)。
   * 解析得到 px 模板时(真实浏览器)`track` 取解析后的列宽,`expected` 是按 C 应有的列数 floor((W+G)/(C+G));
   * 读不出模板时 `track` = C。`tracks` 即列数。
   */
  const geometryOf = (grid) => {
    const s = getComputedStyle(grid);
    const r = grid.getBoundingClientRect();
    const left = px(s.borderLeftWidth) + px(s.paddingLeft);
    const width = r.width - left - px(s.borderRightWidth) - px(s.paddingRight);
    const unit = lengthVar(grid, "--form-col");
    const gap = lengthVar(grid, "--form-gap") ?? px(s.columnGap);
    // 列数优先取解析后的 grid-template-columns(浏览器按小数宽算好的);读不出时按宽度换算。
    const tokens = (s.gridTemplateColumns ?? "").trim().split(/\s+/).filter((t) => /px$/.test(t));
    const resolved = tokens.filter((t) => Math.abs(px(t) - px(tokens[0])) <= 0.5).length;
    const expected = unit ? Math.max(1, Math.floor((width + gap) / (unit + gap) + 0.01)) : 1;
    const stretched = Boolean(unit) && resolved > 0;
    const tracks = unit ? (resolved > 0 ? resolved : expected) : 1;
    const track = stretched ? px(tokens[0]) : (unit ?? 0);
    return { x0: r.left + left, width, unit, track, gap, step: track + gap, tracks, expected, stretched, phone: width < PHONE_REM * remPx() };
  };
  /**
   * 网格的格子:直接子元素(`display: contents` 的包装层往里展开),不可见与绝对 / 固定定位的不算。
   * 表单页脚(`form-footer`)也不算:它是出血到卡片边缘的操作条(负外边距),不是占列的字段 / 开关格。
   */
  const cellsOf = (grid) => {
    const out = [];
    const visit = (el) => {
      for (const child of Array.from(el.children)) {
        const s = getComputedStyle(child);
        if (s.display === "contents") visit(child);
        else if (kit.visible(child) && !/absolute|fixed/.test(s.position) && !child.matches('[data-part="form-footer"]')) out.push(child);
      }
    };
    visit(grid);
    return out;
  };
  /** 左缘到最近列线的偏差(px)。 */
  const lineOffset = (geo, left) => {
    const k = Math.max(0, Math.round((left - geo.x0) / geo.step));
    return left - (geo.x0 + k * geo.step);
  };
  /** 宽度到最近合法宽度的偏差(px):整行(内容宽或全部列)恒合法;非手机时另认 n 列宽 n·T+(n−1)·G。 */
  const widthOffset = (geo, width) => {
    const allTracks = geo.tracks * geo.track + (geo.tracks - 1) * geo.gap;
    const full = Math.min(Math.abs(width - geo.width), Math.abs(width - allTracks));
    if (geo.phone) return full;
    const n = Math.max(1, Math.round((width + geo.gap) / geo.step));
    return Math.min(full, Math.abs(width - (n * geo.track + (n - 1) * geo.gap)));
  };
  /** 字段所在的「行容器」:跳过 FormGridItem 包装层与 `display: contents` 层。 */
  const rowParentOf = (field) => {
    let parent = field.parentElement;
    while (parent && (parent.matches('[data-part="form-grid-item"]') || getComputedStyle(parent).display === "contents")) parent = parent.parentElement;
    return parent;
  };
  /** 格子跨了几列(按宽度取整)。 */
  const columnsOf = (geo, width) => Math.max(1, Math.round((width + geo.gap) / geo.step));
  kit.forms = { px, remPx, lengthVar, gridRoots, geometryOf, cellsOf, lineOffset, widthOffset, columnsOf, rowParentOf };
}

/**
 * 列线网格:格子左缘在列线上、宽度是整列宽或整行,声明了跨度的格子不宽过跨度;根上缺 `--form-col` 的网格整体报一条;
 * 解析出的列数不等于按 C 应有的列数(宿主改写了模板,如 `repeat(2, 1fr)`)也整体报一条。
 */
export function auditFormGridLinesInPage() {
  const kit = window.__easyAlignKit;
  const forms = kit?.forms;
  if (!forms) throw new Error("form kit not installed");
  const out = [];
  const rule = "form-grid-lines";
  /** 声明了跨度(`data-form-span="1"|"2"`)的格子跨的列数不得大于跨度(格子不被拉长);手机宽度不量。 */
  const checkSpan = (geo, cell, width) => {
    const span = Number(cell.getAttribute("data-form-span"));
    if (geo.phone || !(span > 0)) return;
    const spans = forms.columnsOf(geo, width);
    if (spans > span) kit.report(out, { rule, el: cell, delta: spans - span, detail: `cell declares span ${span} but spans ${spans} columns (cells never grow past their span)` });
  };
  for (const grid of forms.gridRoots()) {
    const geo = forms.geometryOf(grid);
    if (!geo.unit) {
      kit.report(out, { rule, el: grid, delta: 1, detail: "grid root without --form-col (hand-rolled tracks bypass the column lines)" });
      continue;
    }
    if (geo.stretched && !geo.phone && geo.tracks !== geo.expected) {
      const detail = `${geo.tracks} columns of ${geo.track.toFixed(1)}px; the column minimum ${geo.unit.toFixed(1)}px gives ${geo.expected} (template overridden)`;
      kit.report(out, { rule, el: grid, delta: Math.abs(geo.tracks - geo.expected), detail });
      continue;
    }
    for (const cell of forms.cellsOf(grid)) {
      const r = cell.getBoundingClientRect();
      const left = forms.lineOffset(geo, r.left);
      const width = forms.widthOffset(geo, r.width);
      const what = geo.phone ? "full row (phone)" : `n·${geo.track.toFixed(1)}+(n−1)·${geo.gap.toFixed(1)} or full row`;
      const detail = `left ${(r.left - geo.x0).toFixed(1)} off line by ${left.toFixed(1)}, width ${r.width.toFixed(1)} vs ${what}`;
      kit.push(out, { rule, el: cell, delta: Math.max(Math.abs(left), Math.abs(width)), detail });
      checkSpan(geo, cell, r.width);
    }
  }
  return out;
}

/** 标签带起在同一行(同一行容器 + 标签带顶边相同)的字段:控件槽顶边与底边相同;库栅格里可见的空标签带所在行须有带标签的格子。 */
export function auditFieldRowsInPage() {
  const kit = window.__easyAlignKit;
  const forms = kit?.forms;
  if (!forms) throw new Error("form kit not installed");
  const out = [];
  const rows = [];
  const bands = document.querySelectorAll('[data-part="field-label"]:not([data-label-band="hidden"]),[data-part="field-label-band"]');
  /** 标签带所属字段自己的(不是嵌套字段的)可见控件槽;找不到返回 null。 */
  const slotOf = (band, field) => {
    const slot = field?.querySelector('[data-part="field-control"]');
    const own = Boolean(slot) && slot.closest('[data-part="field"]') === field;
    return own && kit.visible(band) && kit.visible(slot) ? slot : null;
  };
  for (const band of Array.from(bands)) {
    const field = band.closest('[data-part="field"]');
    const slot = slotOf(band, field);
    if (!slot) continue;
    const parent = forms.rowParentOf(field);
    const top = band.getBoundingClientRect().top;
    const row = rows.find((r) => r.parent === parent && Math.abs(r.top - top) <= kit.tolerance);
    if (row) row.slots.push(slot);
    else rows.push({ parent, top, slots: [slot] });
  }
  /**
   * 空标签带只为与同一视觉行带标签的格子对齐:库栅格(`data-form-grid-body`)里可见的空带(`field-label-band`),
   * 所在行(按格子顶边分)没有显示上方标签的格子 —— 白占一行高(例如被整行项挤到独占一行的无标签勾选)。
   * 「显示上方标签」与库的分行副作用同一口径:Field 格子只看自己的标签行(直接子节点),非 Field 格子里有可见字段标签就算。
   */
  const TOP_LABEL = '[data-part="field-label"]:not([data-label-band="hidden"])';
  const labeled = (cell) => {
    const own = cell.matches('[data-part="field"]') ? Array.from(cell.children).filter((c) => c.matches(TOP_LABEL)) : Array.from(cell.querySelectorAll(TOP_LABEL));
    return own.some(kit.visible);
  };
  /** 空带所在的库栅格 Field 格子;不是库栅格的直接格子时为 null(宿主自排网格不管)。 */
  const gridCellOf = (band) => {
    const cell = band.parentElement;
    const grid = cell ? cell.parentElement : null;
    return cell && grid && cell.matches('[data-part="field"]') && grid.matches("[data-form-grid-body]") ? { cell, grid } : null;
  };
  const rowHasLabel = ({ cell, grid }) => {
    const top = cell.getBoundingClientRect().top;
    return forms.cellsOf(grid).some((c) => Math.abs(c.getBoundingClientRect().top - top) <= kit.tolerance && labeled(c));
  };
  const nameOf = (cell) => cell.querySelector("[aria-label]")?.getAttribute("aria-label") ?? (cell.textContent ?? "").trim().slice(0, 40);
  const auditLoneBands = () => {
    for (const band of Array.from(document.querySelectorAll('[data-part="field-label-band"]')).filter(kit.visible)) {
      const at = gridCellOf(band);
      if (!at || rowHasLabel(at)) continue;
      const detail = `empty label band above "${nameOf(at.cell)}" but no cell on its row shows a label (band should collapse)`;
      kit.report(out, { rule: "field-row-align", el: band, delta: band.getBoundingClientRect().height, detail });
    }
  };
  for (const row of rows) {
    const rects = row.slots.map((el) => ({ el, r: el.getBoundingClientRect() }));
    kit.spread(out, "field-row-align", rects.map((i) => ({ el: i.el, value: i.r.top })), "control slot top");
    kit.spread(out, "field-row-align", rects.map((i) => ({ el: i.el, value: i.r.bottom })), "control slot bottom");
  }
  auditLoneBands();
  return out;
}

/**
 * 字段标签被截断:标签带里裁切溢出(overflow-x hidden / clip,即 `truncate`)的那层 scrollWidth 超出 clientWidth。
 * 只量裁切层:触屏下 `easy-hit` 的透明 ::after 会撑大非裁切祖先的 scrollWidth,那不是截断。读屏专用的隐藏标签与标签里的 `sr-only` 文字(必填)不量。
 */
export function auditFieldLabelTruncationInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const clips = (el) => /hidden|clip/.test(getComputedStyle(el).overflowX ?? "");
  /** 读屏专用文字(`sr-only`:绝对定位的 1px 方框,靠 overflow 裁切藏起来,如必填的「必填」):它本来就被裁成 1px,不是标签被截断。 */
  const srOnly = (el) => {
    const rect = el.getBoundingClientRect();
    return getComputedStyle(el).position === "absolute" && rect.width <= 1 && rect.height <= 1;
  };
  const overflowOf = (el) => (el.clientWidth > 0 && clips(el) && !srOnly(el) ? el.scrollWidth - el.clientWidth : 0);
  for (const band of Array.from(document.querySelectorAll('[data-part="field-label"]:not([data-label-band="hidden"])'))) {
    if (!kit.visible(band)) continue;
    const layers = [band, ...Array.from(band.querySelectorAll("*"))];
    const clipped = layers.find((el) => overflowOf(el) > kit.tolerance);
    if (!clipped) continue;
    const text = (band.querySelector("label") ?? band).textContent?.trim() ?? "";
    kit.report(out, { rule: "field-label-truncated", el: band, delta: overflowOf(clipped), detail: `label "${text}" needs ${clipped.scrollWidth}px, has ${clipped.clientWidth}px` });
  }
  return out;
}

/** 标签以括号单位结尾:「（毫秒）」「(秒)」「(%)」「（占…%）」等;单位放控件后缀(`unit`)或 hint。 */
export function auditFieldLabelUnitsInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const UNIT = /[（(]\s*(?:毫秒|秒|分钟|小时|天|%|％|个|篇|页|条|MB|GB|ms|s|min|h)\s*[)）]$/i;
  const SHARE = /[（(]\s*占[^（()）]*[%％]\s*[)）]$/;
  const labels = document.querySelectorAll('[data-part="field-label"]:not([data-label-band="hidden"]),[data-part="toggle-grid-cell"]');
  for (const band of Array.from(labels)) {
    if (!kit.visible(band)) continue;
    const text = ((band.querySelector("label") ?? band).textContent ?? "").replace(/\s+/g, " ").trim();
    if (UNIT.test(text) || SHARE.test(text)) {
      kit.report(out, { rule: "field-label-unit", el: band, delta: 1, detail: `label "${text}" ends with a unit; use the control's unit suffix or hint` });
    }
  }
  return out;
}

/** 整行开关列表:≥ 4 个兄弟行,每行唯一的可交互控件是行尾的一个开关,且行宽 > 40rem。表格行与 ToggleGrid 内不量。 */
export function auditToggleListsInPage() {
  const kit = window.__easyAlignKit;
  const forms = kit?.forms;
  if (!forms) throw new Error("form kit not installed");
  const out = [];
  const MIN_ROWS = 4;
  const maxRow = 40 * forms.remPx();
  const INTERACTIVE =
    'a[href],button,input:not([type="hidden"]),select,textarea,[role="switch"],[role="checkbox"],[role="radio"],[role="button"],[role="link"],[tabindex]:not([tabindex="-1"])';
  const counts = (el) => Array.from(el.querySelectorAll(INTERACTIVE)).filter((c) => kit.visible(c) && !c.closest('[data-part^="field-help"]')).length;
  /** 只含这一个开关的最高祖先 = 这一行。 */
  const rowOf = (sw) => {
    let row = sw;
    while (row.parentElement && row.parentElement !== document.body && counts(row.parentElement) <= 1) row = row.parentElement;
    return row;
  };
  const isWideTrailingRow = (row, sw) => {
    const r = row.getBoundingClientRect();
    const s = sw.getBoundingClientRect();
    return r.width > maxRow && s.left + s.width / 2 >= r.left + r.width / 2;
  };
  const groups = new Map();
  for (const sw of Array.from(document.querySelectorAll('[role="switch"],.ant-switch'))) {
    if (!kit.visible(sw) || sw.closest('tr,[role="row"],[data-part="toggle-grid"]')) continue;
    const row = rowOf(sw);
    if (!row.parentElement || !isWideTrailingRow(row, sw)) continue;
    groups.set(row.parentElement, [...(groups.get(row.parentElement) ?? []), row]);
  }
  groups.forEach((rows, parent) => {
    if (rows.length < MIN_ROWS) return;
    const width = rows[0].getBoundingClientRect().width;
    kit.report(out, { rule: "toggle-list-wide", el: parent, delta: rows.length, detail: `${rows.length} full-width switch rows (${width.toFixed(0)}px > ${maxRow.toFixed(0)}px); use ToggleGrid` });
  });
  return out;
}

/**
 * 标签在左的字段:控件列(`data-part="field-control"`)不得窄于 6.5rem(`FIELD_START_CONTROL_MIN_REM`,与 Field 并排档同一个数),
 * 控件也不得溢出控件列(scrollWidth > clientWidth)。字段总宽扣掉标签列后放不下控件时报。
 */
export function auditFieldStartControlsInPage() {
  const kit = window.__easyAlignKit;
  const forms = kit?.forms;
  if (!forms) throw new Error("form kit not installed");
  const out = [];
  const CONTROL_MIN_REM = 6.5;
  for (const field of Array.from(document.querySelectorAll('[data-part="field"][data-label-placement="start"]'))) {
    const slot = Array.from(field.querySelectorAll('[data-part="field-control"]')).find((el) => el.closest('[data-part="field"]') === field);
    if (!slot || !kit.visible(field) || !kit.visible(slot)) continue;
    const width = slot.getBoundingClientRect().width;
    const min = CONTROL_MIN_REM * forms.remPx();
    const overflow = slot.clientWidth > 0 ? slot.scrollWidth - slot.clientWidth : 0;
    const delta = Math.max(min - width, overflow);
    const detail = `control column ${width.toFixed(1)}px (needs ≥ ${min.toFixed(1)}px${overflow > 0 ? `, control overflows by ${overflow}px` : ""}); give the field the whole row (start labels take the label column out of it)`;
    kit.push(out, { rule: "field-start-control", el: field, delta, detail });
  }
  return out;
}

/**
 * 字段 → 后续按钮行的间距:字段 / 表单栅格 / 表单分区正下方、在流内的下一个可见兄弟(隐藏节点与绝对 / 固定定位的不算)是动作行(`data-part="action-row"`),
 * 或按钮 / 链接行(自己是或含 `button` / `[role=button]` / `a[href]` / `[data-part=button]`)时,两者上下排布且间距小于分组间距 `--ui-gap-lg`(运行时读;读不到按 8px)就报;
 * 同一列里上下重叠(负间距)同样报。普通输入框 / 复选框不算按钮行,包着别的字段 / 栅格 / 分区的兄弟(走字段间距)不量;
 * 字段在栅格体(`FormGrid` / `FormLayout` / `FormSection` 的网格)里时,只量动作行和只有按钮的行(带输入框的行归栅格的行距)。
 * 对话框 / 抽屉 / 卡片 / 表单页脚里的内容不量(页脚自带留白与分隔线),与字段并排的(横排表单:两者横向不相交)也不量。
 * 库在 `<form>` 的直接子级里自己留这段间距(ActionRow 的 mt、主题里「字段后紧跟的内容」那条);报出来通常是宿主用 `mt-0` 之类盖掉了,
 * 或按钮行不在 `<form>` 的直接子级里(包了一层没有间距的容器)。
 * 经 `page.evaluate` 序列化:常量与辅助函数都放在函数体内。
 */
export function auditFieldActionGapsInPage() {
  const kit = window.__easyAlignKit;
  const forms = kit?.forms;
  if (!forms) throw new Error("form kit not installed");
  const out = [];
  const FALLBACK_PX = 8;
  const ABOVE = '[data-part="field"],[data-part="form-grid"],[data-part="form-section"]';
  const FOOTERS = 'footer,[data-part$="-footer"],[data-test-id$="-footer"]';
  /** 按钮 / 链接;开关(`<button role="switch">`)与复选框式按钮是表单控件,不是按钮行。 */
  const BUTTONISH = 'button:not([role="switch"],[role="checkbox"]),[role="button"],a[href],[data-part="button"]';
  const CONTROLS = "input,select,textarea";
  const GRID_BODIES =
    '[data-part="form-grid-body"],[data-part="form-section-grid-body"],[data-part="form-layout-body"],[data-part="toggle-grid"],[data-form-grid]';
  /** 下一个可见、在流内的兄弟(隐藏节点与绝对 / 固定定位的不算)。 */
  const flowNext = (el) => {
    let next = el.nextElementSibling;
    while (next && (!kit.visible(next) || /absolute|fixed/.test(getComputedStyle(next).position))) next = next.nextElementSibling;
    return next;
  };
  /** 不量的兄弟:不可见、在页脚里、本身是或包着字段 / 栅格 / 分区。 */
  const skipped = (below) => !kit.visible(below) || !!below.closest(FOOTERS) || below.matches(ABOVE) || below.querySelector(ABOVE) !== null;
  /** 要量的兄弟:动作行;或按钮 / 链接行(栅格体里的字段下面,还得是只有按钮的行)。 */
  const measured = (above, below) => {
    if (skipped(below)) return false;
    if (below.matches('[data-part="action-row"]')) return true;
    if (!below.matches(BUTTONISH) && below.querySelector(BUTTONISH) === null) return false;
    return !above.parentElement?.matches(GRID_BODIES) || below.querySelector(CONTROLS) === null;
  };
  /** 并排(横排表单):两者横向不相交。横向相交就是同一列,纵向间距为负 = 重叠,照样要报。 */
  const sideBySide = (a, b) => a.left >= b.right - kit.tolerance || a.right <= b.left + kit.tolerance;
  const describe = (above, below, gap, need) => {
    const part = above.getAttribute("data-part");
    const what = below.getAttribute("data-part") === "action-row" ? "action row" : "button row";
    const where = gap < 0 ? `overlaps the ${part} above it by ${(-gap).toFixed(1)}px` : `sits ${gap.toFixed(1)}px below the ${part} above it`;
    return `${what} ${where} (needs ≥ ${need.toFixed(1)}px, --ui-gap-lg); put it directly in the <form> (the library spaces it) or use ActionRow, no mt-0 / negative margin / wrapper without spacing`;
  };
  /** 一个字段下面的违规(没有或合规返回 null)。 */
  const violationOf = (above) => {
    const below = kit.visible(above) ? flowNext(above) : null;
    if (!below || !measured(above, below)) return null;
    const belowRect = below.getBoundingClientRect();
    const aboveRect = above.getBoundingClientRect();
    const gap = belowRect.top - aboveRect.bottom;
    const need = forms.lengthVar(below, "--ui-gap-lg") ?? FALLBACK_PX;
    if (sideBySide(belowRect, aboveRect) || gap >= need) return null;
    return { rule: "field-action-gap", el: below, delta: need - gap, detail: describe(above, below, gap, need) };
  };
  for (const above of Array.from(document.querySelectorAll(ABOVE))) {
    const violation = violationOf(above);
    if (violation) kit.push(out, violation);
  }
  return out;
}

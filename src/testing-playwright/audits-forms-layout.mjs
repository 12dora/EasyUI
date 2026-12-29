/**
 * 表单版式巡检(依赖 `installKit` + `installControlKit` + `installFormKit` + `installFormLayoutKit`):
 * 1. `form-lone-row`(违规):库的表单栅格(`[data-form-grid-body]`,≥ 2 列,非手机宽度)按格子真实位置分视觉行;
 *    行 R 的下一行只有一个非整行格子 C,而 R 的空列 + R 里未收窄、带 `data-form-span-min` 的格子可让出的列(跨度 − 最小跨度)≥ C 的跨度
 *    —— 弹性跨度没生效(引擎缺陷 / 没重排),C 本该收进 R。
 * 2. `form-min-span`(提示):同上,但只有 R 里没声明 `data-form-span-min` 的 2 列单值控件(普通输入 / 单选 / 实体选择;
 *    不含区间 / 日期时间 / 标签输入 / 组合控件)收窄才放得下 C —— 提示宿主给它声明最小跨度。
 * 3. `form-wide-short`(提示):跨 2 列或整行、控件是单行输入 / 单选的格子,最长可见文字(值与占位取大)不到一列宽的一半 —— 人工复核跨度。
 * 提示不判失败,经 `collectAlignmentNotes` 收集;词表:form-grid-body(`data-form-grid-body`)/ field / field-label;
 * 格子属性:`data-form-span`(1 / 2 / full)、`data-form-span-min`、`data-form-span-shrunk`(引擎收窄过)。
 */

/* ---------- 以下函数经 `page.evaluate` 序列化到浏览器执行:不得引用模块作用域里的任何东西 ---------- */

/** 在 `installFormKit` 之后调用:挂上 `AlignKit.formLayout`(视觉行、单行控件识别、控件文字)。 */
export function installFormLayoutKit() {
  const kit = window.__easyAlignKit;
  const forms = kit?.forms;
  if (!forms || !kit.controls) throw new Error("form / control kit not installed");
  /** 库的表单栅格节点及几何:只量引擎排的栅格,≥ 2 列,非手机宽度。 */
  const bodies = () =>
    forms
      .gridRoots()
      .filter((grid) => grid.matches("[data-form-grid-body]"))
      .map((grid) => ({ grid, geo: forms.geometryOf(grid) }))
      .filter(({ geo }) => geo.unit && !geo.phone && geo.tracks >= 2);
  /** 格子:跨的列数、声明的跨度 / 最小跨度、是否整行、是否被引擎收窄过。 */
  const measure = (geo, el) => {
    const r = el.getBoundingClientRect();
    const span = el.getAttribute("data-form-span");
    const minAttr = el.getAttribute("data-form-span-min");
    const allTracks = geo.tracks * geo.track + (geo.tracks - 1) * geo.gap;
    const full = span === "full" || (span === null && r.width >= Math.min(allTracks, geo.width) - kit.tolerance);
    const cols = Math.min(geo.tracks, forms.columnsOf(geo, r.width));
    return { el, top: r.top, left: r.left, width: r.width, cols, span, min: minAttr === null ? null : Number(minAttr), full, shrunk: el.hasAttribute("data-form-span-shrunk") };
  };
  /** 按顶边分视觉行,行从上到下、行内从左到右。 */
  const rowsOf = (geo, grid) => {
    const rows = [];
    for (const cell of forms.cellsOf(grid).map((el) => measure(geo, el))) {
      const row = rows.find((r) => Math.abs(r.top - cell.top) <= kit.tolerance);
      if (row) row.cells.push(cell);
      else rows.push({ top: cell.top, cells: [cell] });
    }
    rows.forEach((row) => row.cells.sort((a, b) => a.left - b.left));
    return rows.sort((a, b) => a.top - b.top).map((row) => row.cells);
  };
  const EXCLUDE =
    'textarea,.ant-picker,.ant-select-multiple,.ant-cascader,.ant-upload,.ant-transfer,.ant-radio-group,.ant-checkbox-group,.ant-segmented,' +
    '.ant-input-group,.ant-space-compact,.ant-input-number-group-wrapper,table,[role="table"],[role="grid"],[role="radiogroup"],[role="switch"],' +
    '[data-part^="repeatable-rows"],[data-part="form-grid-body"],[data-part="form-section-grid-body"]';
  const TEXT_INPUT = 'input:not([type]),input[type="text"],input[type="search"],input[type="email"],input[type="url"],input[type="tel"],input[type="number"]';
  /**
   * 格子里唯一的单行单值控件(单选 / 实体选择的 antd 壳、数字框、文字输入、原生单选下拉);
   * 多行 / 日期 / 多选 / 级联 / 上传 / 组合 / 明细行 / 表格 / 不止一个控件 → null。
   */
  const singleLineControl = (cell) => {
    if (cell.matches(EXCLUDE) || cell.querySelector(EXCLUDE)) return null;
    const shells = Array.from(cell.querySelectorAll(".ant-select,.ant-input-number")).filter(kit.visible);
    const inputs = Array.from(cell.querySelectorAll(`${TEXT_INPUT},select:not([multiple])`)).filter((el) => kit.visible(el) && !el.closest(".ant-select,.ant-input-number"));
    const controls = [...shells, ...inputs];
    if (controls.length !== 1) return null;
    const el = controls[0];
    const kind = el.matches(".ant-select") ? "select" : el.matches(".ant-input-number") ? "number" : el.matches("select") ? "native-select" : "input";
    return { el, kind };
  };
  /** antd 单选的可见文字:已选值(带选项样式时取值层)与占位,量字体取内容层。 */
  const selectTexts = (el) => {
    const filled = el.querySelector(".ant-select-content-has-value");
    const value = filled ? (filled.querySelector(".ant-select-content-value") ?? filled).textContent : "";
    const placeholder = el.querySelector(".ant-select-placeholder")?.textContent;
    return { font: el.querySelector(".ant-select-content") ?? el, texts: [value ?? "", placeholder ?? ""] };
  };
  /** 控件的可见文字(值、占位)与量字体的元素。 */
  const textsOf = ({ el, kind }) => {
    if (kind === "select") return selectTexts(el);
    if (kind === "native-select") return { font: el, texts: [el.options[el.selectedIndex]?.textContent ?? ""] };
    const input = kind === "number" ? (el.querySelector("input") ?? el) : el;
    return { font: input, texts: [input.value ?? "", input.getAttribute("placeholder") ?? ""] };
  };
  /** 最长可见文字宽(px)。 */
  const longestText = (control) => {
    const { font, texts } = textsOf(control);
    return Math.max(0, ...texts.map((t) => kit.controls.textWidth(font, t.replace(/\s+/g, " ").trim())));
  };
  /** 格子的字段名(标签文字;没有标签取控件名称)。 */
  const nameOf = kit.controls.labelOf;
  /**
   * 「行 R + 下一行只有一个非整行格子 C」的每一对:R 的空列、带最小跨度的格子可让出的列(`gain`)、
   * 没声明最小跨度的 2 列单值控件(`candidates`,区间 / 日期时间 / 标签 / 组合控件不算)。
   */
  const loneRows = (geo, grid) => {
    const rows = rowsOf(geo, grid);
    const out = [];
    for (let i = 0; i + 1 < rows.length; i += 1) {
      const [row, next] = [rows[i], rows[i + 1]];
      if (next.length !== 1 || next[0].full) continue;
      // 带收窄标记、实测却仍宽于 1 列的格子(宿主没生成收窄类 / 被覆盖)照常计入可让出的列,不当作已收。
      const open = row.filter((c) => !c.full && !(c.shrunk && c.cols === 1));
      const free = row.some((c) => c.full) ? 0 : Math.max(0, geo.tracks - row.reduce((t, c) => t + c.cols, 0));
      const gain = open.filter((c) => c.min !== null).reduce((t, c) => t + Math.max(0, c.cols - c.min), 0);
      const candidates = open.filter((c) => c.min === null && c.span === "2" && c.cols >= 2 && /^(select|input)$/.test(singleLineControl(c.el)?.kind ?? ""));
      out.push({ row, lone: next[0], free, gain, candidates });
    }
    return out;
  };
  kit.formLayout = { bodies, measure, rowsOf, loneRows, singleLineControl, textsOf, longestText, nameOf };
}

/** `form-lone-row`:单字段行本可以靠收窄上一行带 `data-form-span-min` 的格子收进上一行。 */
export function auditFormLoneRowsInPage() {
  const kit = window.__easyAlignKit;
  const layout = kit?.formLayout;
  if (!layout) throw new Error("form layout kit not installed");
  const out = [];
  for (const { grid, geo } of layout.bodies()) {
    for (const cell of layout.rowsOf(geo, grid).flat().filter((c) => c.shrunk && c.cols > 1)) {
      const detail = `"${layout.nameOf(cell.el)}" is marked data-form-span-shrunk but spans ${cell.cols} columns (shrink class missing or overridden)`;
      kit.report(out, { rule: "form-lone-row", el: cell.el, delta: cell.cols - 1, detail });
    }
    for (const pair of layout.loneRows(geo, grid)) {
      if (pair.free + pair.gain < pair.lone.cols) continue;
      const name = layout.nameOf(pair.lone.el);
      const detail = `"${name}" (${pair.lone.cols} col) sits alone in its row but fits the row above (${pair.free} free + ${pair.gain} from data-form-span-min cells of ${geo.tracks} columns)`;
      kit.report(out, { rule: "form-lone-row", el: pair.lone.el, delta: pair.lone.cols, detail });
    }
  }
  return out;
}

/** 提示 `form-min-span`:上一行的 2 列单值控件没声明最小跨度,声明了就能把单字段行收上去。 */
export function noteFormMinSpanInPage() {
  const kit = window.__easyAlignKit;
  const layout = kit?.formLayout;
  if (!layout) throw new Error("form layout kit not installed");
  const out = [];
  for (const { grid, geo } of layout.bodies()) {
    for (const pair of layout.loneRows(geo, grid)) {
      const room = pair.free + pair.gain;
      const extra = pair.candidates.reduce((t, c) => t + c.cols - 1, 0);
      if (room >= pair.lone.cols || room + extra < pair.lone.cols) continue;
      const names = pair.candidates.map((c) => `"${layout.nameOf(c.el)}"`).join(", ");
      const detail = `declare minSpan={1} on ${names}: "${layout.nameOf(pair.lone.el)}" would then join the row above instead of sitting alone`;
      const geometry = { columns: geo.tracks, free: pair.free, loneSpan: pair.lone.cols, candidates: pair.candidates.length };
      kit.note(out, { rule: "form-min-span", el: pair.candidates[0].el, detail, geometry });
    }
  }
  return out;
}

/** 提示 `form-wide-short`:跨 2 列 / 整行的单行控件,最长可见文字不到一列宽的一半。 */
export function noteFormWideShortInPage() {
  const kit = window.__easyAlignKit;
  const layout = kit?.formLayout;
  if (!layout) throw new Error("form layout kit not installed");
  const out = [];
  /** 宽格子(跨 2 列 / 整行且实际 ≥ 2 列)里单行控件的最长文字宽;不是这类格子或没有文字为 0。 */
  const wideText = (cell) => {
    const wide = (cell.span === "2" || cell.span === "full") && cell.cols >= 2;
    const control = wide ? layout.singleLineControl(cell.el) : null;
    return control ? layout.longestText(control) : 0;
  };
  for (const { grid, geo } of layout.bodies()) {
    for (const cell of layout.rowsOf(geo, grid).flat()) {
      const text = wideText(cell);
      if (text <= 0 || text >= geo.track / 2) continue;
      const where = cell.span === "full" ? "the full row" : "2 columns";
      const detail = `"${layout.nameOf(cell.el)}" spans ${where} but its longest text needs ${text.toFixed(0)}px (< half a ${geo.track.toFixed(0)}px column); review the span`;
      kit.note(out, { rule: "form-wide-short", el: cell.el, detail, geometry: { width: cell.width, columns: cell.cols, column: geo.track, text } });
    }
  }
  return out;
}

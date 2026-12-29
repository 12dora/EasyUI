/**
 * 控件文字截断(依赖 `installKit` + `installControlKit`):`control-text-truncated`,全页可见控件
 * (表单、抽屉、对话框、工具条、筛选行、卡片标题行、表格工具条与行内编辑器都量)的显示文字被截断:
 * - antd 单选 / 实体选择 / 级联的已选值(`.ant-select-content-has-value`,带选项样式时量 `.ant-select-content-value`)与占位(`.ant-select-placeholder`):
 *   scrollWidth > clientWidth + 1;
 * - 文字输入框、日期框(`.ant-picker input`)、数字框(`.ant-input-number input`)、自动完成的输入:值(空时量占位)按计算字体用 canvas 量宽,
 *   宽过输入框内容盒 + 1px。
 * - 按钮文字(`[data-part="button-label"]`):被同行控件或容器压窄;容器用 `max-width` 封顶(工具栏、表格操作列)与行内链接的省略不算。
 * 豁免:引擎收窄过的格子(`data-form-span-shrunk`)里的已选值 / 输入值(省略 + 悬停是认可的),占位照量;多选 / 标签模式的标签溢出(`+N`);
 * 自定义输入的选择(`-customize`,宿主自画内容);密码框;地址值(`input[type=url]` 或以 `http(s)://` 开头,改由 `url-truncated` 报)与 `UrlField` 里有值的输入框(占位照量)。
 */

/* ---------- 以下函数经 `page.evaluate` 序列化到浏览器执行:不得引用模块作用域里的任何东西 ---------- */

export function auditControlTextTruncationInPage() {
  const kit = window.__easyAlignKit;
  const ctl = kit?.controls;
  if (!ctl) throw new Error("control kit not installed");
  const out = [];
  const rule = "control-text-truncated";
  const SHRUNK = "[data-form-span-shrunk]";
  const ROOTS = ".ant-select,.ant-picker,.ant-input-number,.ant-input-affix-wrapper";
  const clean = (text) => (text ?? "").replace(/\s+/g, " ").trim();
  /** 真的收成了 1 列的收窄格子(标记在、且实测不宽于一条轨道):只有这时已选值的省略才豁免。 */
  const inShrunkCell = (el) => {
    const cell = el.closest(SHRUNK);
    const grid = cell?.parentElement;
    if (!cell || !grid) return false;
    const track = parseFloat(getComputedStyle(grid).gridTemplateColumns.split(/\s+/)[0]);
    return Number.isFinite(track) && cell.getBoundingClientRect().width <= track + kit.tolerance;
  };
  const flag = (el, what, text, need, has) => {
    const root = el.closest(ROOTS) ?? el;
    const name = ctl.labelOf(root);
    const detail = `"${name}" ${what} "${text}" needs ${need.toFixed(0)}px, has ${has.toFixed(0)}px`;
    kit.report(out, { rule, el: root, delta: need - has, detail });
  };
  /** 单行省略的文字层:scrollWidth 超出 clientWidth 1px 以上即截断。 */
  const checkSpan = (el, what) => {
    if (!el || !kit.visible(el) || !(el.clientWidth > 0)) return;
    if (el.scrollWidth > el.clientWidth + 1) flag(el, what, clean(el.textContent), el.scrollWidth, el.clientWidth);
  };
  /** 单选的已选值与占位;多选 / 标签模式只量占位,收窄格子里的已选值豁免。 */
  const checkSelect = (select) => {
    if (select.matches(".ant-select-customize")) return;
    checkSpan(select.querySelector(".ant-select-placeholder"), "placeholder");
    if (select.matches(".ant-select-multiple") || inShrunkCell(select)) return;
    const filled = select.querySelector(".ant-select-content-has-value");
    if (filled) checkSpan(filled.querySelector(".ant-select-content-value") ?? filled, "value");
  };
  /** 有值的地址输入(含 `UrlField` 里的输入框)归 `url-truncated`(audits-url.mjs,提示改用 UrlField),这里不重复报;占位照量。 */
  const handledAsUrl = (input) => {
    const value = input.value ?? "";
    if (value === "") return false;
    return Boolean(input.closest('[data-part="url-field"]')) || input.type === "url" || /^\s*https?:\/\/\S/i.test(value);
  };
  /** 输入框显示的文字:有值量值(收窄格子里豁免),否则量占位;选择框里的搜索框不量(自动完成例外:值就显示在这里,占位另量)。 */
  const shownText = (input) => {
    const select = input.closest(".ant-select");
    if (select && !select.matches(".ant-select-auto-complete")) return null;
    if (handledAsUrl(input)) return null;
    const value = input.value ?? "";
    if (value) return inShrunkCell(input) ? null : { what: "value", text: value };
    const placeholder = select ? "" : (input.getAttribute("placeholder") ?? "");
    return placeholder ? { what: "placeholder", text: placeholder } : null;
  };
  const checkInput = (input) => {
    const shown = shownText(input);
    if (!shown) return;
    const need = ctl.textWidth(input, shown.text);
    const has = ctl.contentWidth(input);
    if (has > 0 && need > has + 1) flag(input, shown.what, clean(shown.text), need, has);
  };
  /** 按钮文字层:到了自己的 `max-width` 封顶才省略的是约定行为,行内链接在窄格里省略也是;其余截断都是被压窄。 */
  const checkButtonLabel = (label) => {
    if (label.closest(".easy-inline-link")) return;
    const cap = parseFloat(getComputedStyle(label).maxWidth);
    if (Number.isFinite(cap) && label.clientWidth >= cap - 1) return;
    checkSpan(label, "button");
  };
  const INPUTS = 'input:not([type]),input[type="text"],input[type="search"],input[type="email"],input[type="url"],input[type="tel"],input[type="number"]';
  Array.from(document.querySelectorAll(".ant-select")).filter(kit.visible).forEach(checkSelect);
  Array.from(document.querySelectorAll(INPUTS)).filter(kit.visible).forEach(checkInput);
  document.querySelectorAll('[data-part="button-label"]').forEach(checkButtonLabel);
  return out;
}

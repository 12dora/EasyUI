/**
 * 地址被截断(0.72.0,依赖 `installKit` + `installControlKit`):`url-truncated`。长地址的末尾省略会吃掉最后一段(最要紧的部分),
 * 地址一律用 `UrlField`(可编辑)/ `UrlText`(只读),它们省略路径中段、保留最后一段、全文在浮层 / title 里。报:
 * - 地址输入框(`input[type=url]` 有值,或任何文字输入框的值以 `http(s)://` 开头)的值宽过内容盒 + 1px;`UrlField` 里的输入框豁免
 *   (显示态由叠层的 UrlText 负责,编辑态显示原串是正常编辑);
 * - 单行省略的文字(`TruncatedText` 的 `[data-truncated]`、antd 表格省略格 `.ant-table-cell-ellipsis`)内容是 `http(s)://` 地址且真被截断;
 * - `UrlText` 撑出父容器(右边超出父级边框盒):说明外层没给 `min-w-0` / 宽度,省略失效。
 * - `UrlField` / `UrlInput` 显示态叠层(`[data-part="url-field-display"]`,0.72.1)与它盖住的输入框文字不一致:字号 / 行高差过 0.5px,
 *   字体族 / 字重 / 字距不同,或叠层文字的起点(左)/ 行盒中线与输入框文字差过容差 —— 聚焦切到原串时文字会跳一档或挪位。
 * 同一输入框的值不再报 `control-text-truncated`(由本规则接管,提示改法);占位照旧归 `control-text-truncated`。
 */

/* ---------- 以下函数经 `page.evaluate` 序列化到浏览器执行:不得引用模块作用域里的任何东西 ---------- */

export function auditUrlTruncationInPage() {
  const kit = window.__easyAlignKit;
  const ctl = kit?.controls;
  if (!ctl) throw new Error("control kit not installed");
  const out = [];
  const rule = "url-truncated";
  const URL_RE = /^\s*https?:\/\/\S/i;
  const clean = (text) => (text ?? "").replace(/\s+/g, " ").trim();
  const INPUTS = 'input:not([type]),input[type="text"],input[type="search"],input[type="url"]';
  const isUrlInput = (input) => {
    const value = input.value ?? "";
    if (!value) return false;
    return input.type === "url" || URL_RE.test(value);
  };
  const checkInput = (input) => {
    if (input.closest('[data-part="url-field"]') || !isUrlInput(input)) return;
    const select = input.closest(".ant-select");
    if (select && !select.matches(".ant-select-auto-complete")) return;
    const need = ctl.textWidth(input, input.value);
    const has = ctl.contentWidth(input);
    if (!(has > 0) || need <= has + 1) return;
    const root = input.closest(".ant-input-affix-wrapper") ?? input;
    const detail = `"${ctl.labelOf(root)}" URL "${clean(input.value)}" needs ${need.toFixed(0)}px, has ${has.toFixed(0)}px; use UrlField (origin + path, middle ellipsis)`;
    kit.report(out, { rule, el: root, delta: need - has, detail });
  };
  const checkText = (el) => {
    if (el.closest('[data-part="url-text"]')) return;
    const text = clean(el.textContent);
    if (!URL_RE.test(text) || !(el.clientWidth > 0) || el.scrollWidth <= el.clientWidth + 1) return;
    const detail = `"${text}" end-ellipsis hides the last path segment (${el.scrollWidth}px in ${el.clientWidth}px); use UrlText (with base in tables)`;
    kit.report(out, { rule, el, delta: el.scrollWidth - el.clientWidth, detail });
  };
  const checkUrlText = (el) => {
    // 只比边框盒:复制按钮在粗指针下的命中区伪元素会撑大 scrollWidth,不算溢出。
    const parent = el.parentElement;
    const over = parent ? el.getBoundingClientRect().right - parent.getBoundingClientRect().right : 0;
    if (!(over > kit.tolerance)) return;
    const value = clean(el.querySelector(".sr-only")?.textContent);
    kit.report(out, { rule, el, delta: over, detail: `UrlText "${value}" overflows its container by ${over.toFixed(0)}px; give the container min-w-0 / a width` });
  };
  const px = (value) => parseFloat(value) || 0;
  const FONT_PROPS = [["fontSize", "font-size", true], ["lineHeight", "line-height", true], ["fontFamily", "font-family"], ["fontWeight", "font-weight"], ["letterSpacing", "letter-spacing"]];
  /** 像素量按数值比(容差 0.5px;`normal` 之类非数值按原串比),其余按计算值原串比。 */
  const differs = (numeric, l, r) => (numeric && !Number.isNaN(parseFloat(l)) && !Number.isNaN(parseFloat(r)) ? Math.abs(px(l) - px(r)) > 0.5 : l !== r);
  const fontDiff = (a, b) => {
    const hit = FONT_PROPS.find(([key, , numeric]) => differs(numeric, a[key] ?? "", b[key] ?? ""));
    return hit ? { name: hit[1], left: a[hit[0]], right: b[hit[0]], delta: Math.abs(px(a[hit[0]]) - px(b[hit[0]])) || 1 } : null;
  };
  const checkDisplay = (shown) => {
    const input = shown.parentElement?.querySelector("input");
    if (!input) return;
    const where = `"${ctl.labelOf(input.closest(".ant-input-affix-wrapper") ?? input)}"`;
    const diff = fontDiff(getComputedStyle(shown), getComputedStyle(input));
    if (diff) {
      const detail = `${where} URL display ${diff.name} ${diff.left} differs from its input (${diff.right}); the text jumps on focus — the display must use the input's control font classes`;
      kit.report(out, { rule, el: shown, delta: diff.delta, detail });
      return;
    }
    const text = shown.firstElementChild;
    if (!text) return;
    const box = input.getBoundingClientRect();
    const own = text.getBoundingClientRect();
    const style = getComputedStyle(input);
    const start = box.left + px(style.borderLeftWidth) + px(style.paddingLeft);
    const dx = own.left - start;
    const dy = own.top + own.height / 2 - (box.top + box.height / 2);
    if (Math.abs(dx) > kit.tolerance) kit.report(out, { rule, el: shown, delta: dx, detail: `${where} URL display text starts ${dx.toFixed(1)}px off the input text; it shifts on focus` });
    else if (Math.abs(dy) > kit.tolerance) kit.report(out, { rule, el: shown, delta: dy, detail: `${where} URL display line sits ${dy.toFixed(1)}px off the input's centre line; it shifts on focus` });
  };
  Array.from(document.querySelectorAll(INPUTS)).filter(kit.visible).forEach(checkInput);
  Array.from(document.querySelectorAll('[data-part="url-field-display"]')).filter(kit.visible).forEach(checkDisplay);
  Array.from(document.querySelectorAll("[data-truncated],.ant-table-cell-ellipsis")).filter(kit.visible).forEach(checkText);
  Array.from(document.querySelectorAll('[data-part="url-text"]')).filter(kit.visible).forEach(checkUrlText);
  return out;
}

/**
 * 表格审计的子工具箱(0.49;依赖 `installKit`):经 `installTableKit` 挂到 `AlignKit.table`,
 * 供 `audits-table.mjs` 的表头截断 / 单元格溢出审计共用同一套量法:
 * - 标题元素取最里层 `.ant-table-column-title`(antd 排序 + 筛选同列时外层包着排序图标);
 * - 标题文字只取可见文字节点(与定宽 `headerTitleText` 同一口径,不含 `hidden` / 读屏专用 / ⓘ 浮层正文);
 * - 冻结列边缘格(`FIX_SHADOW`)的 `::after` 阴影(30px,画在格外)会撑大 `scrollWidth`:表头与表体一律改量子节点实际盒
 *   (左越界、右越界、总宽超出都算),不读这格自己的 `scrollWidth`;
 * - 「可用空间」按裁剪祖先量:标题或图标伸出任一裁剪祖先(直到 `<th>`)即被裁。
 */

/* ---------- 以下函数经 `page.evaluate` 序列化到浏览器执行:不得引用模块作用域里的任何东西 ---------- */

/** 在 `installKit` 之后调用:挂上 `AlignKit.table`。 */
export function installTableKit() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("align kit not installed");
  const ICONS = '.ant-table-column-sorter,.ant-table-filter-trigger,[data-part="info-tooltip"]';
  const HIDDEN_TEXT = `[hidden],.sr-only,${ICONS}`;
  const FIX_SHADOW =
    ".ant-table-cell-fix-start-shadow,.ant-table-cell-fix-end-shadow,.ant-table-cell-fix-start-last,.ant-table-cell-fix-end-first,.ant-table-cell-fix-left-last,.ant-table-cell-fix-right-first";
  const px = (value) => Number.parseFloat(value) || 0;
  const clean = (text) => (text ?? "").replace(/\s+/g, " ").trim();
  const clips = (el) => ["hidden", "clip", "scroll", "auto"].includes(getComputedStyle(el).overflowX);
  const textHidden = (node, root) => {
    for (let cur = node.parentElement; cur; cur = cur.parentElement) {
      const style = getComputedStyle(cur);
      if (cur.matches(HIDDEN_TEXT) || style.display === "none" || style.visibility === "hidden") return true;
      if (cur === root) return false;
    }
    return false;
  };
  const visibleText = (root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const parts = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) if (!textHidden(node, root)) parts.push(node.nodeValue ?? "");
    return clean(parts.join(""));
  };
  const titleOf = (th) =>
    Array.from(th.querySelectorAll(".ant-table-column-title")).find((el) => !el.querySelector(".ant-table-column-title")) ??
    th.querySelector('[data-part="header-title"]') ??
    th;
  /** 元素占的横向范围(没裁剪的内容按 `scrollWidth` 往右延伸);脱离文档流的装饰(拖宽手柄等)不算内容。 */
  const elementSpan = (el) => {
    const position = getComputedStyle(el).position;
    if (!kit.visible(el) || position === "absolute" || position === "fixed") return null;
    const rect = el.getBoundingClientRect();
    return { left: rect.left, right: Math.max(rect.right, rect.left + el.scrollWidth) };
  };
  /** 文字节点的横向范围(Range);空白或量不到返回 null。 */
  const textSpan = (node) => {
    const range = clean(node.nodeValue) ? document.createRange?.() : null;
    range?.selectNodeContents(node);
    const rect = range?.getBoundingClientRect?.();
    return rect && rect.width > 0 ? { left: rect.left, right: rect.right } : null;
  };
  const nodeSpan = (node) => (node.nodeType === Node.ELEMENT_NODE ? elementSpan(node) : node.nodeType === Node.TEXT_NODE ? textSpan(node) : null);
  /** 子节点越出 [left, right] 的最大像素:右越界、左越界(右对齐 / 居中 / RTL)、总宽超出都算。 */
  const overflowPast = (cell, left, right) => {
    const spans = Array.from(cell.childNodes, nodeSpan).filter(Boolean);
    if (spans.length === 0) return { box: right - left, content: 0, delta: 0 };
    const min = Math.min(...spans.map((s) => s.left));
    const max = Math.max(...spans.map((s) => s.right));
    return { box: right - left, content: max - min, delta: Math.max(max - right, left - min, max - min - (right - left)) };
  };
  /** 单元格内容盒(去掉边框与内边距)。 */
  const contentEdges = (cell) => {
    const rect = cell.getBoundingClientRect();
    const style = getComputedStyle(cell);
    return { left: rect.left + px(style.borderLeftWidth) + px(style.paddingLeft), right: rect.right - px(style.borderRightWidth) - px(style.paddingRight) };
  };
  /** 元素伸出它与 `stop`(含)之间任一裁剪祖先的最大像素;没被裁返回 0。 */
  const clippedBeyond = (el, stop) => {
    const rect = el.getBoundingClientRect();
    let worst = 0;
    for (let cur = el.parentElement; cur; cur = cur.parentElement) {
      if (clips(cur)) {
        const box = cur.getBoundingClientRect();
        worst = Math.max(worst, rect.right - box.right, box.left - rect.left);
      }
      if (cur === stop) break;
    }
    return worst;
  };
  /** 可见宽度:行内元素没有 clientWidth,用盒宽。 */
  const widthOf = (el) => (getComputedStyle(el).display === "inline" ? el.getBoundingClientRect().width : el.clientWidth);
  /** 标题自身或其中会裁剪的带字子元素(宿主 `.truncate`)被截断时返回 { el, delta };0px 宽(被挤没)也算。 */
  const truncation = (titleEl) => {
    const inner = Array.from(titleEl.querySelectorAll("*")).filter((el) => clips(el) && !el.closest(HIDDEN_TEXT) && visibleText(el));
    for (const el of [titleEl, ...inner]) {
      const width = widthOf(el);
      if (el.scrollWidth > width + 1) return { el, width, delta: el.scrollWidth - width };
    }
    return null;
  };
  kit.table = { ICONS, FIX_SHADOW, clean, titleOf, visibleText, overflowPast, contentEdges, clippedBeyond, truncation };
}

/**
 * 表体单元格的悬浮全文:只在文字真被截断时给 `<td>` 设 `title`,不截断就不设。
 *
 * 一个机制、以 DOM 实测为准:指针移入单元格时找格内(含 `<td>` 自身)第一个裁剪横向溢出
 * (`overflow-x` 非 `visible`)且 `scrollWidth > clientWidth` 的元素,取它渲染出来的可见文字。
 * 不再遍历 React 子节点 —— 函数组件渲染的文字(原因列、编码 + 名称)与纯文本一样能拿到全文。
 *
 * 跳过:展开箭头 / 占位、按钮、读屏专用文字、`aria-hidden` 装饰;编辑器(输入框 / 选择器)里的截断;
 * 截断元素自己或它到 `<td>` 之间有 `title` 的(antd 选择器等自带悬浮提示);`withEllipsis` 的钳位格(自带 HoverCard)。
 */

const SKIP_TEXT = '[aria-hidden="true"],[data-part="expand-toggle"],[data-part="expand-placeholder"],button,[role="button"],.sr-only,[hidden]';
const EDITOR = "input,textarea,select,[contenteditable],.ant-select,.ant-picker,.ant-input-number,.ant-input-affix-wrapper";
const CLIPPING = new Set(["hidden", "clip", "scroll", "auto"]);
const PLACEHOLDER = "—";

function px(value: string): number {
  return Number.parseFloat(value) || 0;
}

/**
 * 不到 1px 的截断:`scrollWidth` / `clientWidth` 取整后相等,浏览器却已画出省略号。
 * 用 Range 量内容的实际宽度,与元素的内容盒(去掉内边距与边框)比。
 */
function overflowsSubPixel(element: HTMLElement, style: CSSStyleDeclaration): boolean {
  const range = document.createRange();
  range.selectNodeContents(element);
  const contentWidth = range.getBoundingClientRect().width;
  range.detach();
  if (contentWidth <= 0) return false;
  const box = element.getBoundingClientRect().width - px(style.paddingLeft) - px(style.paddingRight) - px(style.borderLeftWidth) - px(style.borderRightWidth);
  return contentWidth > box + 0.01;
}

function clipsAndOverflows(element: Element): boolean {
  if (!(element instanceof HTMLElement) || element.scrollWidth < element.clientWidth) return false;
  const style = getComputedStyle(element);
  if (!CLIPPING.has(style.overflowX)) return false;
  return element.scrollWidth > element.clientWidth || overflowsSubPixel(element, style);
}

/** 截断元素(或它到 `<td>` 之间)自带 `title`、或在编辑器里:悬浮提示归它们自己。 */
function ownsTooltip(element: Element, cell: Element): boolean {
  if (element.closest(EDITOR) || element.closest(SKIP_TEXT)) return true;
  for (let cur: Element | null = element; cur && cur !== cell; cur = cur.parentElement) {
    if (cur.hasAttribute("title")) return true;
  }
  return false;
}

function truncatedElementOf(cell: HTMLElement): Element | null {
  if (clipsAndOverflows(cell)) return cell;
  for (const element of cell.querySelectorAll("*")) {
    if (clipsAndOverflows(element)) return ownsTooltip(element, cell) ? null : element;
  }
  return null;
}

function isInline(element: Element): boolean {
  const display = getComputedStyle(element).display;
  return display === "" || display.startsWith("inline") || display === "contents";
}

/** 可见文字:块级 / flex 子元素之间补空格(「编码」在「名称」上面 → 「编码 名称」)。 */
function visibleText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (!(node instanceof Element) || node.matches(SKIP_TEXT)) return "";
  const inner = Array.from(node.childNodes, visibleText).join("");
  return isInline(node) ? inner : ` ${inner} `;
}

/** 单元格被截断时的全文;没截断(或悬浮提示归别的元素)返回空串。 */
export function overflowTitleOf(cell: HTMLElement): string {
  const truncated = truncatedElementOf(cell);
  if (!truncated) return "";
  const text = Array.from(truncated.childNodes, visibleText).join("").replace(/\s+/g, " ").trim();
  return text === PLACEHOLDER ? "" : text;
}

/** 上次量的那一刻:格宽 + 文字;指针在格内移动(`pointerover`)时只有它变了才重量。 */
const measured = new WeakMap<HTMLElement, string>();

function signatureOf(cell: HTMLElement): string {
  return `${cell.getBoundingClientRect().width}|${cell.textContent ?? ""}`;
}

/**
 * 刷新 `<td>` 的 `title`:截断才有,不截断就去掉。指针移入(`force`)总是重量;指针停在格内时
 * (`pointerover`,行数据刷新、列被拖宽后)只在格宽或文字变了时重量,提示不会停在旧值上。
 */
export function refreshOverflowTitle(cell: HTMLElement, force = true): void {
  const signature = signatureOf(cell);
  if (!force && measured.get(cell) === signature) return;
  measured.set(cell, signature);
  const text = overflowTitleOf(cell);
  if (text) {
    if (cell.getAttribute("title") !== text) cell.setAttribute("title", text);
  } else if (cell.hasAttribute("title")) {
    cell.removeAttribute("title");
  }
}

/** 表体单元格包装给要测的 `<td>` 打的标记(宿主 / antd 自己给了 `title`、工具列不打)。 */
export const OVERFLOW_TITLE_ATTR = "data-overflow-title";

/** `withEllipsis` 的钳位格自带截断浮层(HoverCard):这种格子不量,悬浮提示归它。 */
const OWN_CLAMP_TITLE = '[data-part="clamp-cell"]';

interface PendingMeasure {
  cell: HTMLElement;
  force: boolean;
}

/** 捕获阶段 + 被动:注册与摘除用同一份选项。 */
const LISTENER: AddEventListenerOptions = { capture: true, passive: true };

let pending: PendingMeasure | null = null;
let frame = 0;
let watchers = 0;

function flushMeasure(): void {
  frame = 0;
  const next = pending;
  pending = null;
  if (!next?.cell.isConnected) return;
  if (next.cell.querySelector(OWN_CLAMP_TITLE)) {
    next.cell.removeAttribute("title");
    return;
  }
  refreshOverflowTitle(next.cell, next.force);
}

/** 一帧只量一次:同一帧里扫过多个格子只量最后停下的那个,同一格的多次移动合并(移入算 `force`)。 */
function queueMeasure(cell: HTMLElement, force: boolean): void {
  pending = pending?.cell === cell ? { cell, force: pending.force || force } : { cell, force };
  if (frame === 0) frame = requestAnimationFrame(flushMeasure);
}

function onPointerOver(event: PointerEvent): void {
  const target = event.target;
  if (!(target instanceof Element)) return;
  // 先找最近的格子,再看它有没有标记:嵌套表格里没打标记的工具格不会被算到外层带标记的 `<td>` 上。
  const cell = target.closest<HTMLElement>("td");
  if (!cell?.hasAttribute(OVERFLOW_TITLE_ATTR)) return;
  // 从格外移入 = 指针移入(总是重量);格内子元素之间移动 = 只在格宽 / 文字变了时重量。
  const related = event.relatedTarget;
  queueMeasure(cell, !(related instanceof Node && cell.contains(related)));
}

/**
 * 表体挂载时登记:整页只挂一个被动的 `pointerover` 委托监听,在捕获阶段接(格内宿主处理函数
 * `stopPropagation` 也拦不住),按最近的 `<td>` 分发、只量带标记的那格;最后一个表体卸载时摘掉。返回注销函数。
 */
export function watchOverflowTitles(): () => void {
  if (typeof document === "undefined") return () => undefined;
  if (watchers === 0) document.addEventListener("pointerover", onPointerOver, LISTENER);
  watchers += 1;
  return () => {
    watchers -= 1;
    if (watchers > 0) return;
    document.removeEventListener("pointerover", onPointerOver, LISTENER);
    if (frame !== 0) cancelAnimationFrame(frame);
    frame = 0;
    pending = null;
  };
}

/**
 * 单元格节点的文字:截断外壳取 `title`、手机卡片取标题 / 勾选框读屏名、判占位单元格,共用这一个口径
 * (表体单元格的悬浮全文按 DOM 实测,见 `cell-overflow-title`)。
 * 字符串 / 数字原样;检索高亮的 `HighlightText` 取它的 `text`(命中与否都一样);只包着一段文字的元素
 * (宿主的 `<b>张三</b>`、钳位 span)取里面的文字;更复杂的节点(多个子节点、数组)返回 `null`,不猜。
 * `depth`:最多穿过几层元素(缺省不限;判占位只看一层,更深的结构宁可留着;`HighlightText` 不算一层)。
 */
import { isValidElement } from "react";

import { textWidthUnits } from "../primitives/content-width";
import { HighlightText } from "../primitives/highlight-text";

export function nodeText(node: unknown, depth = Number.POSITIVE_INFINITY): string | null {
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (!isValidElement<{ text?: unknown; children?: unknown }>(node)) return null;
  // 检索高亮只是换了文字的写法,不算一层包装。
  if (node.type === HighlightText) return nodeText(node.props.text, depth);
  return depth > 0 ? nodeText(node.props.children, depth - 1) : null;
}

/** 读屏专用 / 隐藏的宿主元素:看不见,不占表头宽度。 */
function isHiddenElement(props: { className?: unknown; hidden?: unknown; style?: unknown }): boolean {
  if (props.hidden === true) return true;
  if (typeof props.className === "string" && /(?:^|\s)sr-only(?:\s|$)/.test(props.className)) return true;
  const style = props.style as { display?: unknown; visibility?: unknown } | undefined;
  return style?.display === "none" || style?.visibility === "hidden";
}

/**
 * 表头标题的可见文字(含必填星号等内联片段);没给标题或标题是渲染函数时返回空串。
 * 只走宿主元素(`<span>` 等)与片段,跳过读屏专用 / 隐藏元素;函数组件(`<InfoTooltip>`、宿主自己的标题组件)
 * 不往里猜 —— 它们渲染什么由运行时决定,需要按文字定宽的列给 `headerText`。
 */
export function headerTitleText(title: unknown): string {
  if (typeof title === "string" || typeof title === "number") return String(title).trim();
  if (Array.isArray(title)) return title.map(headerTitleText).filter(Boolean).join("").trim();
  if (!isValidElement<{ text?: unknown; children?: unknown; className?: unknown; hidden?: unknown; style?: unknown }>(title)) return "";
  if (title.type === HighlightText) return headerTitleText(title.props.text);
  if (typeof title.type === "function" || typeof title.type === "object") return "";
  return isHiddenElement(title.props) ? "" : headerTitleText(title.props.children);
}

/**
 * 表头单列宽度预算(px),按浏览器实测校准:14px 半粗汉字 14px(7px/unit);排序图标 12 + 间距 4;筛选图标 20 + 间距 4。
 * 水平内边距按列的位置:中间列 8+8 再留 4px 字宽估算余量,取 20;首 / 末数据列一侧是表格边距
 * (`--eui-table-edge`,常规 16、紧凑 12),按常规取 8+16 = 24(`edge`)。
 */
const HEADER_UNIT_PX = 7;
const HEADER_PADDING_PX = 20;
const HEADER_EDGE_PADDING_PX = 24;
const SORT_ICON_SLOT_PX = 16;
const FILTER_ICON_SLOT_PX = 24;
const REQUIRED_STAR_SLOT_PX = 12;
const TOOLTIP_ICON_SLOT_PX = 18;
const RESIZE_HANDLE_SLOT_PX = 4;

export interface HeaderWidthColumn {
  title?: unknown;
  /** 表头标题的纯文字,只用来定列宽;标题是函数组件(运行时才知道文字)时给,缺省从 `title` 的宿主元素里取。 */
  headerText?: string;
  sorter?: unknown;
  filters?: unknown;
  filterDropdown?: unknown;
  filterIcon?: unknown;
  required?: boolean;
  tooltip?: unknown;
  resizable?: boolean;
  width?: number | string;
}

/**
 * 表头内容所需的最小列宽(px):标题字宽(`textWidthUnits`) + 排序/筛选/检索/必填/提示图标槽 + 单元格水平内边距。
 * 没有标题文字(勾选列 / 展开列 / 无标题工具列)时返回 0。`edge`:首 / 末数据列(外侧是表格边距)。
 */
export function headerMinWidthOf(column: HeaderWidthColumn, edge = false): number {
  const title = headerTextOf(column);
  if (!title) return 0;
  const textPx = Math.ceil(textWidthUnits(title) * HEADER_UNIT_PX);
  return textPx + (edge ? HEADER_EDGE_PADDING_PX : HEADER_PADDING_PX) + iconSlotsPx(column, title);
}

/** 表头标题旁各图标槽(排序 / 筛选 / 必填星号 / 说明 / 拖宽手柄)占的宽度之和。 */
function iconSlotsPx(column: HeaderWidthColumn, title: string): number {
  const filtered = Boolean(column.filters || column.filterDropdown || column.filterIcon);
  const slots: readonly [boolean, number][] = [
    [Boolean(column.sorter), SORT_ICON_SLOT_PX],
    [filtered, FILTER_ICON_SLOT_PX],
    [Boolean(column.required) && !title.startsWith("*"), REQUIRED_STAR_SLOT_PX],
    [Boolean(column.tooltip), TOOLTIP_ICON_SLOT_PX],
    [Boolean(column.resizable), RESIZE_HANDLE_SLOT_PX],
  ];
  return slots.reduce((sum, [on, px]) => (on ? sum + px : sum), 0);
}

/** 表头定宽用的文字:`headerText` → 标题里宿主元素的可见文字。 */
export function headerTextOf(column: HeaderWidthColumn): string {
  return column.headerText?.trim() || headerTitleText(column.title);
}

/** 列已经有数字 `width` 时,把缺省宽度抬到至少容下表头标题与图标槽;没给数字宽度时原样不动。 */
export function withFittedHeaderWidth<T extends HeaderWidthColumn>(column: T): T {
  if (typeof column.width !== "number" || !Number.isFinite(column.width) || column.width <= 0) return column;
  const need = headerMinWidthOf(column);
  return need > column.width ? { ...column, width: need } : column;
}

/* ---------- `fit` 列实测的 DOM 小函数(`EditableTable` 与列表表格共用)---------- */
/*
 * 文字跨度、包装内边距、根节点有没有排版。量的是文字节点的排版跨度,不受当前列宽影响,所以量值不随列宽来回变。
 * 放在这里(表格各入口已经连着的叶子模块):列表表格的轻入口不为它多连模块。
 */

function canWalk(): boolean {
  return typeof document !== "undefined" && typeof document.createRange === "function" && typeof document.createTreeWalker === "function";
}

/** 计入宽度的文字节点:有字、不在读屏专用元素或 `hidden` 元素里(格内字段的隐藏标签、浮层的读屏说明)。 */
function countedText(node: Node): boolean {
  return Boolean(node.textContent?.trim()) && !node.parentElement?.closest(".sr-only, [hidden]");
}

/** 元素里计入宽度的文字节点(文档顺序)。 */
function countedTexts(element: Element): Node[] {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const nodes: Node[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) if (countedText(node)) nodes.push(node);
  return nodes;
}

interface TextBox {
  left: number;
  right: number;
}

/** 文字节点的排版范围(最左字到最右字);没有可见文字时 `null`。 */
function textBox(element: Element): TextBox | null {
  if (!canWalk()) return null;
  const range = document.createRange();
  let left = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  for (const node of countedTexts(element)) {
    range.selectNodeContents(node);
    const rect = range.getBoundingClientRect();
    if (rect.width <= 0) continue;
    left = Math.min(left, rect.left);
    right = Math.max(right, rect.right);
  }
  return right > left ? { left, right } : null;
}

/**
 * 元素里文字的排版跨度(px,最左字到最右字):只看文字节点,块级包装的盒宽(随列宽)不算,
 * 所以量值不随当前列宽变;单行省略被裁掉的部分也算在内。
 */
export function textExtent(element: Element): number {
  const box = textBox(element);
  return box ? box.right - box.left : 0;
}

function px(value: string): number {
  return Number.parseFloat(value) || 0;
}

export function horizontalPadding(element: Element): number {
  if (typeof getComputedStyle !== "function") return 0;
  const style = getComputedStyle(element);
  return px(style.paddingLeft) + px(style.paddingRight);
}

/** 文字到格之间各层包装的左右内边距(表格式的只读值行盒、`ControlText` 自己的内边距);从第一个计入的文字节点往上走。 */
export function insetOf(element: Element, cell: Element | null): number {
  if (!canWalk()) return 0;
  const text = countedTexts(element)[0];
  let inset = 0;
  for (let node = text?.parentElement ?? null; node && node !== cell; node = node.parentElement) inset += horizontalPadding(node);
  return inset;
}

/**
 * 只读 / 显示内容的宽:文字跨度 + 包装的内边距。量时临时禁止折行(显示格可以折行,折了的跨度≈当前列宽,列就永远长不宽),量完还原。
 */
export function displayWidth(element: HTMLElement, cell: HTMLElement | null): number {
  const previous = element.style.whiteSpace;
  element.style.whiteSpace = "nowrap";
  const width = textExtent(element) + insetOf(element, cell);
  element.style.whiteSpace = previous;
  return width;
}

/** 右侧的内边距 + 边框(px)。 */
function endChrome(style: CSSStyleDeclaration): number {
  return px(style.paddingRight) + px(style.borderRightWidth);
}

/** 计入内容宽的非文字元素:图标、图片(在文字前后都算)。 */
const INLINE_CHROME = "svg, img";

interface ContentBox extends TextBox {
  /** 最右的一项(文字节点或图标):它外面各层包装的右内边距 / 边框算进宽度。 */
  last: Node;
}

/** 一次遍历:可见的文字节点与图标的排版范围;最右一项按右缘取(`display: none` 的宽 0,不算)。 */
function contentBox(cell: Element): ContentBox | null {
  const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  const range = document.createRange();
  let box: ContentBox | null = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const rect = rectOfContent(node, range);
    if (!rect || rect.width <= 0) continue;
    if (!box) box = { left: rect.left, right: rect.right, last: node };
    else {
      box.left = Math.min(box.left, rect.left);
      if (rect.right >= box.right) box = { left: box.left, right: rect.right, last: node };
    }
  }
  return box;
}

function rectOfContent(node: Node, range: Range): DOMRect | null {
  if (node.nodeType === Node.TEXT_NODE) {
    if (!countedText(node)) return null;
    range.selectNodeContents(node);
    return range.getBoundingClientRect();
  }
  const element = node as Element;
  if (!element.matches(INLINE_CHROME) || element.parentElement?.closest(`.sr-only, [hidden], ${INLINE_CHROME}`)) return null;
  return element.getBoundingClientRect();
}

/** 格自己左右的内边距与边框(px)。 */
export function cellChromeOf(cell: Element): number {
  const style = getComputedStyle(cell);
  return px(style.paddingLeft) + px(style.paddingRight) + px(style.borderLeftWidth) + px(style.borderRightWidth);
}

/** 操作格（`[data-part="row-actions"]`）：inline-flex 包装盒宽 + 格左右内边距与边框，准确包含按钮内边距、描边、间距与纯图标按钮。 */
function rowActionsCellWidth(cell: HTMLElement, own: number): number {
  const wrapper = cell.querySelector<HTMLElement>("[data-part='row-actions']");
  if (!wrapper) return 0;
  const width = wrapper.getBoundingClientRect().width;
  return width > 0 ? width + own : 0;
}

/**
 * 列表表格一格内容的宽(px;没有可见文字 / 图标时 0),量时格已禁止折行、强制起始对齐(`table.css` 的 `.eui-fit-measuring`):
 * 前导 = 最左一项 − 格的内容盒左缘(展开箭头、树缩进、头像、前置图标都在里面,与当前列宽无关);
 * + 内容跨度(文字与 `svg` / `img` 图标,含末尾的外链图标)+ 最右一项外各层包装的右内边距与右边框 + 格自己左右的内边距与边框。
 * 操作格同时取 `[data-part="row-actions"]` 自身 inline-flex 盒宽与格边距之和的大值，避免纯图标按钮或按钮边框漏算。
 * 只按从左到右排版量:右到左(RTL)排版不支持(前导会量成空白)。
 */
export function cellContentWidth(cell: HTMLElement): number {
  if (!canWalk() || typeof getComputedStyle !== "function") return 0;
  const style = getComputedStyle(cell);
  const own = cellChromeOf(cell);
  const actionsWidth = rowActionsCellWidth(cell, own);
  const box = contentBox(cell);
  if (!box) return actionsWidth;
  const contentLeft = cell.getBoundingClientRect().left + px(style.borderLeftWidth) + px(style.paddingLeft);
  const lead = Math.max(0, box.left - contentLeft);
  let trail = 0;
  for (let node = box.last.parentElement; node && node !== cell; node = node.parentElement) trail += endChrome(getComputedStyle(node));
  return Math.max(actionsWidth, lead + (box.right - box.left) + trail + own);
}

/**
 * 根节点有没有排版:藏在 `hidden` / `display: none` 的容器里(未激活的分步、`keepMounted` 的页签 / 折叠)时所有量值都是 0,
 * 量了会把列收回下限 —— 这时不量,保留上次的宽,等显示出来再量。
 */
export function hasLayout(root: HTMLElement): boolean {
  return typeof root.checkVisibility === "function" ? root.checkVisibility() : root.getClientRects().length > 0;
}

/** 根节点宽 0 → 有宽的翻转(从隐藏变为显示)触发重量。 */
export const hasWidth = (size: { width: number }) => size.width > 0;

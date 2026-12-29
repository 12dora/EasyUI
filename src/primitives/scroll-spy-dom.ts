import type { SpySection } from "./scroll-spy-model";

/**
 * 滚动跟随的 DOM 测量:判定线、落点、补落、滚到底、列尾空白。
 *
 * 滚动区 `root` = `nearestScrollContainer`(AppShell 下是工作区 `<main>`);`null` = 文档自身滚动(视口),
 * 此时原点是视口顶边、滚动位置是 `window.scrollY`。判定规则在 `scroll-spy-model.ts`。
 * 所有偏移的原点都是滚动区的**内边距盒**顶边(`getBoundingClientRect` 的那条边)。
 */

/** 落点在页眉下沿之下再留的呼吸位(px)。 */
export const SECTION_OFFSET_PX = 16;

/** 量出来的位置容差:亚像素的滚动位置与矩形永远差那么一点。 */
export const LAND_EPSILON_PX = 1;

/** 缺省的吸顶页眉:`PageHeader sticky`。 */
export const DEFAULT_SPY_HEADER = '[data-part="page-header"][data-sticky]';

function hasStyles(): boolean {
  return typeof window !== "undefined" && typeof window.getComputedStyle === "function";
}

function rootTopOf(root: Element | null): number {
  return root?.getBoundingClientRect().top ?? 0;
}

function rootBottomOf(root: Element | null): number {
  if (root) return root.getBoundingClientRect().bottom;
  return typeof window === "undefined" ? 0 : window.innerHeight;
}

/** 滚动区的上内边距(视口为 0)。 */
export function paddingTopOf(root: Element | null): number {
  if (!root || !hasStyles()) return 0;
  const padding = Number.parseFloat(window.getComputedStyle(root).paddingTop);
  return Number.isFinite(padding) ? padding : 0;
}

/** 当前滚动位置。 */
export function scrollTopOf(root: Element | null): number {
  if (root) return root.scrollTop;
  return typeof window === "undefined" ? 0 : window.scrollY;
}

/**
 * 找吸顶页眉:有滚动区时只在它里面找 —— `sticky` 只在自己的滚动容器里吸,别的滚动区里的页眉(抽屉背后的页面页眉)
 * 盖不住这条带子,量它只会把判定线带偏;文档自身滚动时在整个文档里找。`null` 选择器 = 不让开页眉。
 */
export function findSpyHeader(root: Element | null, selector: string | null): Element | null {
  if (selector === null || typeof document === "undefined") return null;
  return root ? root.querySelector(selector) : document.querySelector(selector);
}

/**
 * 吸顶页眉的下沿在滚动区里的位置(px,内边距盒口径)。
 *
 * 已经吸住时直接量矩形 —— 那才是它此刻真正盖住的那一条(换行变高、亚像素都算在里面)。
 * 还没吸住时按吸住后的位置推算:sticky 的 `top` 从滚动区**内容盒**顶边起算,换算回内边距盒口径
 * 就是 `上内边距 + top`,于是推算值 = `高度 + top + 上内边距`;`top-0` / `-top-px` 的页眉推算值与静止时
 * 量到的是同一条边,`top` 抵掉整圈内边距的页眉同样靠这个式子成立。非 `sticky` 或量不到时返回 0。
 */
export function stickyHeaderBottom(root: Element | null, header: Element | null): number {
  if (!header || !hasStyles()) return 0;
  const rect = header.getBoundingClientRect();
  if (rect.height <= 0) return 0;
  const style = window.getComputedStyle(header);
  if (style.position !== "sticky") return 0;
  const inset = Number.parseFloat(style.top);
  const stickyTop = Number.isFinite(inset) ? inset : 0;
  const rootTop = rootTopOf(root);
  const padding = paddingTopOf(root);
  // 吸住后顶边落在 `上内边距 + top` 这条线上(留 1px 容差)。
  if (rect.top - rootTop <= stickyTop + padding + LAND_EPSILON_PX) return Math.max(0, rect.bottom - rootTop);
  return Math.max(0, rect.height + stickyTop + padding);
}

/** 落点线:页眉下沿再留一点呼吸位。 */
export function lineOffsetOf(headerOffset: number): number {
  return headerOffset + SECTION_OFFSET_PX;
}

/**
 * 可视带比例判定线:页眉下沿到滚动区底边这段可视带,自上而下 `ratio` 处。
 * 不高过落点线(比例为 0、可视带太矮时退回落点线)。
 */
export function bandLineOf(root: Element | null, headerOffset: number, ratio: number): number {
  const land = lineOffsetOf(headerOffset);
  if (ratio <= 0) return land;
  const height = rootBottomOf(root) - rootTopOf(root);
  return Math.max(land, Math.round(headerOffset + (height - headerOffset) * ratio));
}

/** 分区顶边停在落点线上时的 `scrollTop`:直接算,不靠 `scroll-margin-top` / `scrollIntoView` 的对齐口径。 */
function scrollTopFor(root: Element | null, node: Element, line: number): number {
  const top = scrollTopOf(root) + node.getBoundingClientRect().top - rootTopOf(root);
  return Math.max(0, Math.round(top - line));
}

/** 滚到分区:它的顶边停在落点线上。 */
export function landSection(root: Element | null, node: Element, line: number, behavior: ScrollBehavior): void {
  const top = scrollTopFor(root, node, line);
  if (!root) {
    if (typeof window !== "undefined" && typeof window.scrollTo === "function") window.scrollTo({ top, behavior });
    return;
  }
  // `scrollTo` 在老浏览器里可能没有。
  if (typeof root.scrollTo === "function") root.scrollTo({ top, behavior });
  else root.scrollTop = top;
}

/**
 * 到站之后给跳转目标补落一刀:顶边没压在落点线上(超出容差)就按现量的线再落一次,返回是否真的补了。
 * 平滑滚动的终点从不精确,而且滚动途中页眉才吸住时,到站那一刻的线已经往下挪了。
 */
export function relandSection(root: Element | null, node: Element | null, line: number): boolean {
  if (!node) return false;
  const drift = node.getBoundingClientRect().top - rootTopOf(root) - line;
  if (Math.abs(drift) <= LAND_EPSILON_PX) return false;
  landSection(root, node, line, "auto");
  return true;
}

/**
 * 现量一遍分区:位置相对判定线(`offset`);可见带的上沿是 `visibleOffset`(缺省同判定线),
 * 以上已经看不见的不参与判定。判定线压在可视带中段时可见带仍从落点线算:刚点的短分区整块在
 * 判定线以上,它仍然看得见,到站那一帧还要认领得到它。
 */
export function readSections(
  nodes: ReadonlyMap<string, Element>,
  root: Element | null,
  offset: number,
  visibleOffset: number = offset,
): SpySection[] {
  const rootTop = rootTopOf(root);
  const line = rootTop + offset;
  const top = rootTop + visibleOffset;
  const bottom = rootBottomOf(root);
  return [...nodes].map(([id, node]) => {
    const rect = node.getBoundingClientRect();
    return { id, top: rect.top - line, visible: rect.bottom > top && rect.top < bottom };
  });
}

/** 滚动区是否已经到底(1px 容差)。 */
export function atScrollEnd(root: Element | null): boolean {
  if (root) return root.scrollHeight - root.scrollTop - root.clientHeight <= LAND_EPSILON_PX;
  if (typeof document === "undefined") return false;
  const doc = document.documentElement;
  return doc.scrollHeight - window.scrollY - window.innerHeight <= LAND_EPSILON_PX;
}

/** 列尾要补的空白:最后一个分区的顶边也要够得到落点线(短的末个分区靠它才能被点亮)。 */
export function tailSpace(root: Element | null, last: Element | null, offset: number): number {
  if (!last) return 0;
  const band = rootBottomOf(root) - rootTopOf(root) - offset;
  const height = last.getBoundingClientRect().height;
  return Math.max(0, Math.round(band - height));
}

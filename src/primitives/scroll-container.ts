/**
 * 最近的纵向滚动容器(全库唯一判定,SplitPane 带高与 FormFooter scroll-padding 共用)。
 *
 * 祖先 `el` 计为滚动容器,须同时满足:
 * 1. computed `overflow-y` ∈ auto / scroll / overlay;且
 * 2. 是「声明的滚动根」—— `<main>`、`.easy-workspace`(AppShell / 紧凑框架主区)或带 `data-scroll-root`
 *    属性;或当前确有可滚内容(`scrollHeight > clientHeight`)。
 * 第 2 条排除只写了 `overflow-x-hidden` 的普通节点:CSS 规范会把它的 `overflow-y: visible` 计算成 auto,
 * 但它从不滚动。到 `<body>` / `<html>` 为止;没找到返回 `null`(= 文档自身滚动 / 视口)。
 */
const SCROLLING = new Set(["auto", "scroll", "overlay"]);

function isDeclaredScrollRoot(el: HTMLElement): boolean {
  return el.tagName === "MAIN" || el.classList.contains("easy-workspace") || el.hasAttribute("data-scroll-root");
}

export function isScrollContainer(el: HTMLElement): boolean {
  if (!SCROLLING.has(window.getComputedStyle(el).overflowY)) return false;
  return isDeclaredScrollRoot(el) || el.scrollHeight > el.clientHeight;
}

export function nearestScrollContainer(node: Element): HTMLElement | null {
  for (let parent = node.parentElement; parent; parent = parent.parentElement) {
    if (parent === document.body || parent === document.documentElement) return null;
    if (isScrollContainer(parent)) return parent;
  }
  return null;
}

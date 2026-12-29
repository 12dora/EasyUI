"use client";

import { useEffect, useRef, type Key, type RefObject } from "react";

/**
 * 行定位:从详情页逐条浏览回到列表时,把「刚看过的那一行」滚进视野并闪一下底色(`highlightRowKey`)。
 *
 * 只认 DOM:行在 `tr[data-row-key]`(antd 表格,含树形展开出来的子行)/ `li[data-row-key]`(手机卡片)上;
 * 行不在 DOM 里(翻页没翻到、父行没展开、虚拟表体滚出视口)就什么都不做,等数据变了再试。
 * 高亮是行元素上的 `data-row-locate` 属性(table.css 画底色动画),不经 React 的 `rowClassName` / `onRow`,
 * 所以与行动画、当前行、勾选选中互不干扰;到点(`ROW_LOCATE_MS`)或换行 / 卸载时摘掉。
 */
export const ROW_LOCATE_ATTR = "data-row-locate";
/** 高亮保留时长:比 table.css 里的动画略长,动画自己播完,属性只是兜底摘掉。 */
export const ROW_LOCATE_MS = 2400;

const ROW_SELECTOR = "tr[data-row-key], li[data-row-key]";

/** 容器里第一条 key 匹配的行(按字符串比较,与 antd 写进 `data-row-key` 的口径一致);没有返回 null。 */
export function findTableRow(root: ParentNode, key: Key): HTMLElement | null {
  const wanted = String(key);
  for (const row of Array.from(root.querySelectorAll<HTMLElement>(ROW_SELECTOR))) {
    if (row.getAttribute("data-row-key") === wanted) return row;
  }
  return null;
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export interface LocateRowOptions {
  /** 高亮保留毫秒数,缺省 `ROW_LOCATE_MS`。 */
  durationMs?: number;
}

/**
 * 命令式入口:在 `root` 里找到 key 对应的行,滚到视野中间(最近的滚动容器,表格自己的滚动区也算;
 * 系统减少动态时直接跳过去,不平滑滚动)并打上高亮。返回「摘掉高亮」函数;行不在 DOM 里返回 null。
 */
export function locateTableRow(root: ParentNode | null, key: Key, options: LocateRowOptions = {}): (() => void) | null {
  const row = root ? findTableRow(root, key) : null;
  if (!row) return null;
  row.scrollIntoView?.({ block: "center", inline: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  // 同一行再次定位:先摘再加,CSS 动画才会重播。
  row.removeAttribute(ROW_LOCATE_ATTR);
  void row.offsetWidth;
  row.setAttribute(ROW_LOCATE_ATTR, "true");
  const timer = window.setTimeout(() => row.removeAttribute(ROW_LOCATE_ATTR), options.durationMs ?? ROW_LOCATE_MS);
  return () => {
    window.clearTimeout(timer);
    row.removeAttribute(ROW_LOCATE_ATTR);
  };
}

interface Located {
  key: string | null;
  clear: (() => void) | null;
}

/**
 * 四张表格共用的接线:`key` 给了就在 `rows`(渲染的行数据,变了就重试)落到容器里时定位一次;
 * 找到之前每次数据变化都再找(异步加载、翻到对应页之后才出现),找到后同一个 key 不再重复滚动;
 * `key` 变成 `undefined` 后再给回来,算新的一次。
 */
export function useRowLocate(rootRef: RefObject<HTMLElement | null>, key: Key | undefined, rows: unknown): void {
  const located = useRef<Located>({ key: null, clear: null });
  useEffect(() => {
    const state = located.current;
    if (key === undefined) {
      state.clear?.();
      located.current = { key: null, clear: null };
      return;
    }
    const wanted = String(key);
    if (state.key === wanted) return;
    const clear = locateTableRow(rootRef.current, wanted);
    if (!clear) return;
    state.clear?.();
    located.current = { key: wanted, clear };
  }, [rootRef, key, rows]);
  useEffect(
    () => () => {
      located.current.clear?.();
      located.current = { key: null, clear: null };
    },
    [],
  );
}

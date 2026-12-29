"use client";

import { useLayoutEffect, type RefObject } from "react";

/** 侧栏展开态页脚的内容高度(px),由页脚槽实测后写在槽上;没测到(服务端首帧)时 CSS 按 `--easy-sidebar-footer-rows` 估算。 */
export const SIDEBAR_FOOTER_CONTENT_VAR = "--easy-sidebar-footer-content-h";

/** 页脚子元素整体占的高度:最上沿到最下沿(含子元素之间的间距);没有子元素为 null。 */
export function footerContentHeight(slot: HTMLElement): number | null {
  const rects = [...slot.children].map((child) => child.getBoundingClientRect());
  if (rects.length === 0) return null;
  return Math.ceil(Math.max(...rects.map((rect) => rect.bottom)) - Math.min(...rects.map((rect) => rect.top)));
}

function writeHeight(slot: HTMLElement): void {
  const height = footerContentHeight(slot);
  if (height === null || height <= 0) slot.style.removeProperty(SIDEBAR_FOOTER_CONTENT_VAR);
  else slot.style.setProperty(SIDEBAR_FOOTER_CONTENT_VAR, `${height}px`);
}

/**
 * 展开态页脚按内容实测定高(宿主放的行高低不一时不在底部留空),仍是确定的长度,收起 / 展开的高度过渡照常;
 * 窄轨形态不写(那里是 auto)。子元素增减或尺寸变化时重测。
 */
export function useSidebarFooterHeight(ref: RefObject<HTMLElement | null>, variant: "sidebar" | "rail"): void {
  useLayoutEffect(() => {
    const slot = ref.current;
    if (!slot) return undefined;
    if (variant !== "sidebar" || typeof ResizeObserver === "undefined") {
      slot.style.removeProperty(SIDEBAR_FOOTER_CONTENT_VAR);
      return undefined;
    }
    const resize = new ResizeObserver(() => writeHeight(slot));
    const watchChildren = () => {
      resize.disconnect();
      for (const child of slot.children) resize.observe(child);
      writeHeight(slot);
    };
    const mutations = new MutationObserver(watchChildren);
    mutations.observe(slot, { childList: true });
    watchChildren();
    return () => {
      resize.disconnect();
      mutations.disconnect();
    };
  }, [ref, variant]);
}

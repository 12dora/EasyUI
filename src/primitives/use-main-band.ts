"use client";

import { useEffect, useLayoutEffect, useState, type RefObject } from "react";

import { nearestScrollContainer } from "./scroll-container";
import { useElementSize } from "./use-element-size";

/**
 * 可视带口径。`position: sticky` 的 `top` 从滚动容器的内容盒顶边起算(上内边距之下,Chromium 实测),
 * 所以 `top: 0` 的吸顶元素贴在内容盒顶边、可用高度是内容盒高度:
 * - `content`(缺省):滚动口减去上下内边距。配 `top: 0`(或在其上再加偏移),侧栏底边停在下内边距之上,不被裁。
 * - `padding`:整个滚动口高(含内边距)。只在宿主元素用负 `top`(`-<上内边距>`)抵消内边距、贴齐滚动口边缘时用;
 *   配 `top: 0` 会比可视区多出一个上内边距,底部被裁。
 * 滚动根没有内边距时两种口径相同。
 */
export type MainBand = "padding" | "content";

export interface UseMainBandOptions {
  /** 带高口径,缺省 `content`(与 `sticky top: 0` 的起算边一致)。 */
  band?: MainBand;
}

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * 量「滚动根可视带」高度并写成 CSS 变量(`SplitPane mode="document"` 的侧栏封顶用它)。
 * 公开入口:`@easy-enterprise/ui/primitives/split-pane`(也在 primitives / 根入口)。
 *
 * 滚动根 = `nearestScrollContainer`(见 scroll-container.ts;AppShell 下是主区 `<main>`;自建滚动容器标 `data-scroll-root`,
 * 挂载时还没溢出也能认出);
 * 找不到(文档自身滚动,如打印框、普通页面)就用视口高度(视口没有内边距,两种口径相同)。
 * 滚动根尺寸由 `useElementSize` 跟踪(视口时听 `resize`);变量写在 `ref` 元素自己身上,
 * CSS 里 `var(<varName>, 100dvh)` 兜底未量到的首帧。
 */
export function useMainBand(ref: RefObject<HTMLElement | null>, varName: string, options: UseMainBandOptions = {}): void {
  const { band = "content" } = options;
  const [root, setRoot] = useState<HTMLElement | null>(null);
  useIsomorphicLayoutEffect(() => {
    setRoot(ref.current ? nearestScrollContainer(ref.current) : null);
  }, [ref]);
  const content = useElementSize(root);
  const viewport = useViewportHeight(root === null);
  useIsomorphicLayoutEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const height = root ? content.height + (band === "padding" ? verticalPadding(root) : 0) : viewport;
    node.style.setProperty(varName, `${height}px`);
    return () => {
      node.style.removeProperty(varName);
    };
  }, [ref, varName, root, content.height, band, viewport]);
}

function verticalPadding(root: HTMLElement): number {
  const style = window.getComputedStyle(root);
  return (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.paddingBottom) || 0);
}

/** 视口高度(文档自身滚动时的可视带);`enabled` 为 false 时不监听。 */
function useViewportHeight(enabled: boolean): number {
  const [height, setHeight] = useState(() => (typeof window === "undefined" ? 0 : window.innerHeight));
  useEffect(() => {
    if (!enabled) return undefined;
    const write = () => setHeight(window.innerHeight);
    write();
    window.addEventListener("resize", write);
    return () => window.removeEventListener("resize", write);
  }, [enabled]);
  return height;
}

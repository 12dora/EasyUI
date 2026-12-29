"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

import { nearestScrollContainer } from "./scroll-container";
import { stickyRootMargin } from "./sticky-root-margin";
import { DESKTOP_MEDIA_QUERY } from "./use-media-query";

/**
 * 吸顶元素是否已经「贴住」(PageHeader `sticky` 用它切 `data-stuck` 与阴影)。
 * 公开入口:`@easy-enterprise/ui/primitives/use-sticky-stuck`(也在 primitives / 根入口):宿主自己的吸顶条
 * (筛选栏、分节标题)同样「贴住才出阴影」,元素须是 `sticky -top-px`(见下),`ref` 挂到该元素上。
 *
 * 做法:元素自己吸在 `top: -1px`(`-top-px`),再用 `IntersectionObserver` 以 threshold 1 观察它本身 ——
 * 静止时整块都在滚动口里(比例 1);一旦贴住,顶上那 1px 被滚动口裁掉,比例 < 1。
 * 不用独立的哨兵节点:页头通常是模板 `gap-4` 栈的直接子项,多一个兄弟节点就多吃一份 gap。
 *
 * root = `nearestScrollContainer`(全库唯一的滚动根判定:外壳 `<main>`;只写了 `overflow-x-hidden` 的祖先不算;没有就是视口),
 * 挂载时找一次:自建滚动容器若挂载时内容还没溢出,须标 `data-scroll-root`,否则回落视口、永远不算贴住。元素做 root 时相交矩形取它的**内边距盒**,
 * 而吸顶线从**内容盒**顶边起算,两者差一个上内边距(外壳是 `--app-shell-main-pt`),
 * 所以 root 顶边用负 `rootMargin` 收进同样的距离再放回 0.5px 容差:静止时元素顶边正好落在收进后的 root 顶边上,
 * 缩放 / 小数 DPR 下比例可能算成 0.9999,容差让静止态稳定在「整块可见」;贴住时顶边在 root 顶边之上 1px,超出容差。
 * 判定优先比较 `boundingClientRect.top < rootBounds.top`(元素比滚动口高时底边被裁也不会误判),拿不到 rootBounds 才退回比例。
 * 内边距跨 md 断点会换数,断点变化时重新观察一次。
 * 没有 `IntersectionObserver` 的环境(单测、老浏览器)一直是未贴住:元素照常吸顶,只是不给阴影。
 *
 * `settled`:第一次观测结果提交、又过了一帧之后才为 true。阴影的过渡只在 `settled` 后打开 ——
 * 页面挂载时滚动位置已经让元素贴住(返回、锚点)的话,首次观测从「未贴住」翻到「贴住」,不该把阴影淡入出来。
 */
export function useStickyStuck<T extends HTMLElement>(enabled: boolean): { ref: RefObject<T | null>; stuck: boolean; settled: boolean } {
  const ref = useRef<T>(null);
  const [stuck, setStuck] = useState(false);
  const [measured, setMeasured] = useState(false);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!enabled) {
      // 关掉后一切从头来:再打开是一次新的「首次观测」,不带着旧的 stuck / settled 把阴影淡入。
      setStuck(false);
      setMeasured(false);
      setSettled(false);
      return undefined;
    }
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return undefined;
    const root = nearestScrollContainer(node);
    const onEntries = (entries: readonly IntersectionObserverEntry[]) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      setStuck(isStuckEntry(entry));
      setMeasured(true);
    };
    let observer = observeSelf(node, root, onEntries);
    const media = typeof window.matchMedia === "function" ? window.matchMedia(DESKTOP_MEDIA_QUERY) : undefined;
    const onMedia = () => {
      observer.disconnect();
      observer = observeSelf(node, root, onEntries);
    };
    media?.addEventListener?.("change", onMedia);
    return () => {
      media?.removeEventListener?.("change", onMedia);
      observer.disconnect();
    };
  }, [enabled]);
  useEffect(() => {
    if (!measured || settled) return undefined;
    // 先让「首次观测」的样式提交并绘制,下一帧再开过渡。
    if (typeof window.requestAnimationFrame !== "function") {
      setSettled(true);
      return undefined;
    }
    const frame = window.requestAnimationFrame(() => setSettled(true));
    return () => window.cancelAnimationFrame(frame);
  }, [measured, settled]);
  return { ref, stuck: enabled && stuck, settled: enabled && settled };
}

function isStuckEntry(entry: IntersectionObserverEntry): boolean {
  const bounds = entry.rootBounds;
  return bounds ? entry.boundingClientRect.top < bounds.top : entry.intersectionRatio < 1;
}

function paddingTopOf(root: Element | null): number {
  if (!root) return 0;
  const padding = Number.parseFloat(window.getComputedStyle(root).paddingTop);
  return Number.isFinite(padding) ? padding : 0;
}

function observeSelf(
  node: Element,
  root: Element | null,
  onEntries: (entries: readonly IntersectionObserverEntry[]) => void,
): IntersectionObserver {
  const inset = paddingTopOf(root);
  const observer = new IntersectionObserver(onEntries, { root, rootMargin: stickyRootMargin(inset), threshold: [1] });
  observer.observe(node);
  return observer;
}

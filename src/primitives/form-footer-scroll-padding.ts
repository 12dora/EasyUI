"use client";

import { useEffect, useLayoutEffect } from "react";

import { nearestScrollContainer } from "./scroll-container";
import { useElementSize } from "./use-element-size";

/**
 * 吸底 FormFooter 给最近滚动容器写 `scroll-padding-bottom` 与 `--easy-sticky-footer-height`(自身高度 + offsetBottom,像素):
 * 校验滚入视口时浏览器自动让开底栏,且不覆盖滚动容器自身的 `padding-bottom`(保留 AppShell `<main>` 的
 * `--app-shell-main-pb` 与 CompactAppFrame 的安全区内边距,避免破坏负值 `bottom` 抵消公式)。
 * 同一容器可有多条底栏:按容器登记,取最大值,最后一条卸载时还原容器原内联值。
 */
const FOOTER_HEIGHT_VAR = "--easy-sticky-footer-height";

/**
 * 悬浮条(RecordNavigator)要让开的底部障碍物标记:吸底的 FormFooter / SaveBar 根节点自带,AppShell 版权页脚自带;
 * 宿主自建的底部动作条加 `data-easy-float-avoid` 同样生效(值为 `"false"` 时不算)。悬浮条按几何让开,见 `useFloatAvoidLift`。
 */
export const FLOAT_AVOID_ATTRIBUTE = "data-easy-float-avoid";

interface ContainerEntry {
  previousScrollPadding: string;
  previousFooterHeight: string;
  heights: Map<symbol, number>;
}

const registry = new Map<HTMLElement, ContainerEntry>();

/** 吸底栏把高度写到哪个容器(最近的滚动容器,没有就是文档根);悬浮条找障碍物用同一个判定。 */
export function scrollContainerOf(element: HTMLElement): HTMLElement {
  const found = nearestScrollContainer(element);
  if (found) return found;
  const fallback = document.scrollingElement;
  return fallback instanceof HTMLElement ? fallback : document.documentElement;
}

function apply(container: HTMLElement, entry: ContainerEntry) {
  const max = Math.max(0, ...entry.heights.values());
  const px = `${max}px`;
  container.style.scrollPaddingBottom = px;
  container.style.setProperty(FOOTER_HEIGHT_VAR, px);
}

function register(container: HTMLElement, key: symbol, height: number) {
  let entry = registry.get(container);
  if (!entry) {
    entry = {
      previousScrollPadding: container.style.scrollPaddingBottom,
      previousFooterHeight: container.style.getPropertyValue(FOOTER_HEIGHT_VAR),
      heights: new Map(),
    };
    registry.set(container, entry);
  }
  entry.heights.set(key, height);
  apply(container, entry);
}

function unregister(container: HTMLElement, key: symbol) {
  const entry = registry.get(container);
  if (!entry) return;
  entry.heights.delete(key);
  if (entry.heights.size > 0) {
    apply(container, entry);
    return;
  }
  container.style.scrollPaddingBottom = entry.previousScrollPadding;
  if (entry.previousFooterHeight) {
    container.style.setProperty(FOOTER_HEIGHT_VAR, entry.previousFooterHeight);
  } else {
    container.style.removeProperty(FOOTER_HEIGHT_VAR);
  }
  registry.delete(container);
}

/** 与 useElementSize 同一口径:服务端用 useEffect,浏览器在绘制前写入,首帧就让开。 */
const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * 尺寸只经 `useElementSize` 量(border 盒):footer 自身高度 + 探针高度(offsetBottom 可能是只在 footer 上可解析的
 * var(),由 footer 内的探针元素就地换算成像素)。两者传元素本身(callback ref 存进 state),探针随 offsetBottom 挂上 / 卸下时自动换观察对象。
 */
export function useFooterScrollPadding(footer: HTMLElement | null, probe: HTMLElement | null, enabled: boolean) {
  const footerSize = useElementSize(footer, { box: "border", enabled });
  const probeSize = useElementSize(probe, { box: "border", enabled });
  const height = Math.ceil(footerSize.height + (probe ? probeSize.height : 0));
  useIsomorphicLayoutEffect(() => {
    if (!enabled || !footer) return undefined;
    const container = scrollContainerOf(footer);
    const key = Symbol("form-footer");
    register(container, key, height);
    return () => unregister(container, key);
  }, [footer, enabled, height]);
}

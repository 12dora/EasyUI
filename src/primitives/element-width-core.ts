"use client";

/**
 * 元素尺寸的底层:量盒子、ResizeObserver(自有 / 全库共用)、目标解析,以及只关心**宽度**的轻量钩子 `useElementWidth`。
 * `useElementSize` / `useElementSizeVersion`(`use-element-size.ts`)建在这层之上;只需要「宽度 → 一个派生值」的小组件
 * (折叠步骤按容器宽度取档)直接用 `useElementWidth`,不把 `useElementSize` 的多元素求和、滞回、浅比较等整套逻辑打进入口。
 * 观察与量法只有这一份。
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

/** `content` = 内容盒(不含内边距与边框);`border` = 边框盒(`getBoundingClientRect` 口径)。 */
export type ElementSizeBox = "content" | "border";

export interface ElementSize {
  width: number;
  height: number;
}

function paddingOf(element: Element): { x: number; y: number } {
  if (typeof getComputedStyle !== "function") return { x: 0, y: 0 };
  const style = getComputedStyle(element);
  const px = (value: string) => Number.parseFloat(value) || 0;
  return { x: px(style.paddingLeft) + px(style.paddingRight), y: px(style.paddingTop) + px(style.paddingBottom) };
}

/** 同步读一次(挂载 / 无 ResizeObserver 的环境)。 */
export function readElementSize(element: Element, box: ElementSizeBox): ElementSize {
  if (box === "border") {
    const rect = element.getBoundingClientRect();
    return { width: rect.width, height: rect.height };
  }
  const padding = paddingOf(element);
  return { width: Math.max(0, element.clientWidth - padding.x), height: Math.max(0, element.clientHeight - padding.y) };
}

export function entrySize(entry: ResizeObserverEntry, box: ElementSizeBox): ElementSize {
  if (box === "border") {
    const border = entry.borderBoxSize?.[0];
    if (border) return { width: border.inlineSize, height: border.blockSize };
    return readElementSize(entry.target, "border");
  }
  return { width: entry.contentRect.width, height: entry.contentRect.height };
}

export type EntryListener = (entries: readonly ResizeObserverEntry[]) => void;

interface SharedPool {
  readonly listeners: Map<Element, Set<EntryListener>>;
  observer: ResizeObserver | null;
}

/** 共用观察器按盒模型分池(同一 ResizeObserver 对同一元素只能登记一种 box);最后一个订阅者退订时断开并丢掉观察器。 */
const sharedPools: Partial<Record<ElementSizeBox, SharedPool>> = {};

/** 一次回调里的条目按订阅者归批:观察 m 个元素的订阅者一次收到它的全部条目,只汇总一次。 */
function dispatchShared(pool: SharedPool, entries: readonly ResizeObserverEntry[]): void {
  const batches = new Map<EntryListener, ResizeObserverEntry[]>();
  for (const entry of entries) {
    for (const listener of pool.listeners.get(entry.target) ?? []) {
      const batch = batches.get(listener);
      if (batch) batch.push(entry);
      else batches.set(listener, [entry]);
    }
  }
  for (const [listener, batch] of batches) listener(batch);
}

function unobserveShared(box: ElementSizeBox, element: Element, listener: EntryListener): void {
  const pool = sharedPools[box];
  const listeners = pool?.listeners.get(element);
  if (!pool || !listeners?.delete(listener) || listeners.size > 0) return;
  pool.listeners.delete(element);
  pool.observer?.unobserve(element);
  if (pool.listeners.size === 0) {
    pool.observer?.disconnect();
    pool.observer = null;
  }
}

function observeShared(element: Element, listener: EntryListener, box: ElementSizeBox): () => void {
  const pool = (sharedPools[box] ??= { listeners: new Map(), observer: null });
  pool.observer ??= new ResizeObserver((entries) => dispatchShared(pool, entries));
  const listeners = pool.listeners.get(element);
  if (listeners) listeners.add(listener);
  else {
    pool.listeners.set(element, new Set([listener]));
    pool.observer.observe(element, { box: `${box}-box` });
  }
  return () => unobserveShared(box, element, listener);
}

/** 调用方自己的观察器(不走共用表):只量一两个元素的小组件用它,不把共用分发逻辑打进入口。 */
export function observeOwn(elements: readonly Element[], listener: EntryListener, box: ElementSizeBox = "content"): () => void {
  const observer = new ResizeObserver(listener);
  const options: ResizeObserverOptions = { box: `${box}-box` };
  for (const element of elements) observer.observe(element, options);
  return () => observer.disconnect();
}

/** 观察一组元素:`shared` 走共用观察器,否则自己 new 一个;按 `box` 传入真实的 ResizeObserver box 选项;返回退订函数。 */
export function observeElements(
  elements: readonly Element[],
  listener: EntryListener,
  shared: boolean,
  box: ElementSizeBox = "content",
): () => void {
  if (shared) {
    const stops = elements.map((element) => observeShared(element, listener, box));
    return () => {
      for (const stop of stops) stop();
    };
  }
  return observeOwn(elements, listener, box);
}

/** 单个元素(ref 对象或元素本身),或一组元素(须是稳定引用,换了会重新观察)。 */
export type ElementSizeTarget = RefObject<Element | null> | Element | readonly Element[] | null;

export function resolveTargets(target: ElementSizeTarget): readonly Element[] {
  if (!target) return [];
  if (Array.isArray(target)) return target;
  const single = "current" in target ? target.current : (target as Element);
  return single ? [single] : [];
}

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * 观察单个元素的内容宽度,换算成派生值 `select(width, previous)`;结果与上次 `Object.is` 相等时不重渲染。
 * 测到之前 / `enabled=false` / 元素为空时返回 `undefined`;量到 0(隐藏)时 `select` 可原样返回 `previous` 沿用上次判定。
 * `select` 只在尺寸变化时调用(按最近一次渲染的引用),换引用不重连观察器。
 */
export function useElementWidth<T>(element: Element | null, select: (width: number, previous: T | undefined) => T, enabled = true): T | undefined {
  const [value, setValue] = useState<T | undefined>(undefined);
  const latest = useRef(select);
  useIsomorphicLayoutEffect(() => {
    latest.current = select;
  });
  useIsomorphicLayoutEffect(() => {
    if (!enabled || !element) return undefined;
    const apply = (width: number) => setValue((previous) => latest.current(width, previous));
    apply(readElementSize(element, "content").width);
    if (typeof ResizeObserver === "undefined") return undefined;
    return observeOwn([element], (entries) => {
      const entry = entries[entries.length - 1];
      if (entry) apply(entrySize(entry, "content").width);
    });
  }, [element, enabled]);
  return enabled ? value : undefined;
}

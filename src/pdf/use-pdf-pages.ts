"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

import type { PdfjsDocument, PdfjsPage } from "./pdfjs-like";

/** 页面占位槽的标记(JSX 里直接写 `data-page-slot={页码}`):连续滚动的页、缩略图都按它观察可见性、量滚动位置。 */
export const PAGE_SLOT_ATTRIBUTE = "data-page-slot";

/** 视口上下各预留一屏:滚到之前就开始画,快速滚动不露白。 */
const VISIBLE_MARGIN = "100% 0px";

/**
 * 按需取页代理,按文档缓存(连续滚动 / 缩略图只取看得见的页)。取页失败交给 `onError`(与单页模式同一错误态)。
 */
export function usePageProxies(doc: PdfjsDocument | null, wanted: readonly number[], onError: (error: unknown) => void): ReadonlyMap<number, PdfjsPage> {
  const cache = useRef<{ doc: PdfjsDocument | null; pages: Map<number, PdfjsPage> }>({ doc: null, pages: new Map() });
  const [, setVersion] = useState(0);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  });
  if (cache.current.doc !== doc) cache.current = { doc, pages: new Map() };
  const key = wanted.join(",");
  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    const pages = cache.current.pages;
    for (const pageNumber of key.split(",").map(Number)) {
      if (!pageNumber || pages.has(pageNumber)) continue;
      doc
        .getPage(pageNumber)
        .then((page) => {
          pages.set(pageNumber, page);
          if (!cancelled) setVersion((value) => value + 1);
        })
        .catch((error: unknown) => {
          if (!cancelled) onErrorRef.current(error);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [doc, key]);
  return cache.current.pages;
}

function slotNumber(element: Element): number {
  return Number(element.getAttribute(PAGE_SLOT_ATTRIBUTE));
}

function applyEntries(previous: ReadonlySet<number>, entries: readonly IntersectionObserverEntry[]): ReadonlySet<number> {
  const next = new Set(previous);
  for (const entry of entries) {
    if (entry.isIntersecting) next.add(slotNumber(entry.target));
    else next.delete(slotNumber(entry.target));
  }
  return next;
}

function allPages(count: number): ReadonlySet<number> {
  return new Set(Array.from({ length: count }, (_, index) => index + 1));
}

/**
 * `root` 里哪些页槽在视口附近(上下各一屏)。没有 IntersectionObserver 的环境(旧 WebView、测试)视为全部可见。
 */
export function useVisiblePages(rootRef: RefObject<HTMLElement | null>, count: number, enabled: boolean): ReadonlySet<number> {
  const [visible, setVisible] = useState<ReadonlySet<number>>(() => new Set([1]));
  useEffect(() => {
    const root = rootRef.current;
    if (!enabled || !root || count <= 0) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(allPages(count));
      return;
    }
    const observer = new IntersectionObserver((entries) => setVisible((previous) => applyEntries(previous, entries)), { root, rootMargin: VISIBLE_MARGIN });
    for (const slot of root.querySelectorAll(`[${PAGE_SLOT_ATTRIBUTE}]`)) observer.observe(slot);
    return () => observer.disconnect();
  }, [rootRef, count, enabled]);
  return visible;
}

/** 滚动位置对应的页:顶边越过视口上方三分之一处的最后一页;滚到底算最后一页。 */
export function pageAtScroll(viewport: HTMLElement): number | null {
  const slots = [...viewport.querySelectorAll(`[${PAGE_SLOT_ATTRIBUTE}]`)];
  if (slots.length === 0) return null;
  if (viewport.scrollTop > 0 && viewport.scrollTop + viewport.clientHeight >= viewport.scrollHeight - 2) return slotNumber(slots[slots.length - 1] as Element);
  const line = viewport.getBoundingClientRect().top + viewport.clientHeight / 3;
  let current = slotNumber(slots[0] as Element);
  for (const slot of slots) {
    if (slot.getBoundingClientRect().top > line) break;
    current = slotNumber(slot);
  }
  return current;
}

/** 内容区滚动时报告当前页(每帧最多一次)。 */
export function useScrollPage(viewportRef: RefObject<HTMLElement | null>, enabled: boolean, onScrollPage: (page: number) => void): void {
  const callbackRef = useRef(onScrollPage);
  useEffect(() => {
    callbackRef.current = onScrollPage;
  });
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!enabled || !viewport) return;
    let frame: ReturnType<typeof setTimeout> | null = null;
    const report = () => {
      frame = null;
      const page = pageAtScroll(viewport);
      if (page !== null) callbackRef.current(page);
    };
    const onScroll = () => {
      if (frame === null) frame = setTimeout(report, 16);
    };
    viewport.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      viewport.removeEventListener("scroll", onScroll);
      if (frame !== null) clearTimeout(frame);
    };
  }, [viewportRef, enabled]);
}

export interface PdfPageSize {
  width: number;
  height: number;
}

/** 全部页在 scale 1 下的尺寸(连续滚动的占位与文档级适合宽度、缩略图的逐页缩放)。 */
export interface PdfPageSizes {
  /** `sizes[i]` = 第 i+1 页;还没量到为 undefined。 */
  sizes: readonly (PdfPageSize | undefined)[];
  /** 已量到的页里最宽的一页(连续滚动的适合宽度按它算,滚到宽窄不同的页不跳缩放);未知为 0。 */
  maxWidth: number;
  /** 第 1 页(未量到的页按它占位);未知为 0×0。 */
  base: PdfPageSize;
}

const ZERO_SIZE: PdfPageSize = { width: 0, height: 0 };
/** 每量这么多页提交一次(另加第 1 页与最后一页),长文档不逐页重渲染。 */
const SIZE_BATCH = 16;

function summarize(sizes: readonly (PdfPageSize | undefined)[]): PdfPageSizes {
  const maxWidth = sizes.reduce((max, size) => Math.max(max, size?.width ?? 0), 0);
  return { sizes, maxWidth, base: sizes[0] ?? ZERO_SIZE };
}

const NO_SIZES = summarize([]);

async function readSizes(doc: PdfjsDocument, cancelled: () => boolean, onBatch: (sizes: PdfPageSize[]) => void): Promise<void> {
  const sizes: PdfPageSize[] = [];
  for (let n = 1; n <= doc.numPages; n += 1) {
    if (cancelled()) return;
    const { width, height } = (await doc.getPage(n)).getViewport({ scale: 1 });
    sizes.push({ width, height });
    if (!cancelled() && (n === 1 || n % SIZE_BATCH === 0 || n === doc.numPages)) onBatch([...sizes]);
  }
}

/** 量全部页的尺寸(pdf.js 取页代理不渲染,很便宜);`enabled` 为 false 时不量。 */
export function usePageSizes(doc: PdfjsDocument | null, enabled: boolean, onError: (error: unknown) => void): PdfPageSizes {
  const [state, setState] = useState<{ doc: PdfjsDocument; sizes: PdfPageSizes } | null>(null);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  });
  useEffect(() => {
    if (!doc || !enabled) return;
    let cancelled = false;
    readSizes(doc, () => cancelled, (sizes) => setState({ doc, sizes: summarize(sizes) })).catch((error: unknown) => {
      if (!cancelled) onErrorRef.current(error);
    });
    return () => {
      cancelled = true;
    };
  }, [doc, enabled]);
  return enabled && state?.doc === doc ? state.sizes : NO_SIZES;
}

// 库以源码发布,由宿主打包器把 `process.env.NODE_ENV` 内联成字面量(同 table-measure)。
declare const process: { readonly env: { readonly NODE_ENV?: string } };

/**
 * 连续滚动 / 缩略图要求外框定高(`fill` 或 `className` 给高度):否则内容区随全部页撑高,
 * 「只画视口附近的页」失效、缩略图栏也不滚。内容区比窗口还高时开发期提示一次。
 */
export function useUnboundedViewportWarning(viewportRef: RefObject<HTMLElement | null>, active: boolean): void {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" || !active || typeof window === "undefined") return;
    const viewport = viewportRef.current;
    if (!viewport || viewport.clientHeight <= window.innerHeight + 1) return;
    // eslint-disable-next-line no-console -- 开发期接线提示
    console.warn(
      "[easyui/PdfPreview] scrollMode=\"continuous\" / thumbnails 需要定高外框(fill,或 className 给高度如 h-[70vh]):" +
        "当前内容区随页面撑高,视口外的页也会被画出来。",
    );
  }, [viewportRef, active]);
}

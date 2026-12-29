"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

import { pageTextOf, type PdfHitSegment } from "./pdf-find-model";
import "./pdf-text-layer.css";
import type { PdfjsLike, PdfjsPage, PdfjsTextLayer, PdfjsTextLayerParams, PdfjsViewport } from "./pdfjs-like";

/** 本页的一处命中:全文序号 + 落在各文字项里的段。 */
export interface PdfPageHit {
  index: number;
  segments: readonly PdfHitSegment[];
}

export interface PdfTextLayerProps {
  pdfjs: PdfjsLike;
  page: PdfjsPage;
  /** pdfjs 视口 scale(CSS 尺寸,与画布同一个)。 */
  cssScale: number;
  hits: readonly PdfPageHit[];
  /** 当前命中的全文序号;不在本页时照常传,本页只标出属于自己的。 */
  activeIndex: number;
  /** 每次跳转递增:当前命中在本页时滚进视野。 */
  revealSeq: number;
  /**
   * 已滚过的跳转序号(各页文本层共用一个):重挂、缩放重画文本层时不再滚,只有新的一次跳转才滚;
   * 目标页晚于跳转才挂上(连续滚动滚到才画)时照样补滚一次。
   */
  revealHandled: { current: number };
}

interface RenderedLayer {
  page: PdfjsPage;
  divs: readonly HTMLElement[];
  texts: readonly string[];
}

/** pdf.js 文本层靠容器上的缩放变量排版:4.x 读 `--scale-factor`,5.x 读 `--total-scale-factor`(含 UserUnit)。 */
function writeScaleVariables(container: HTMLElement, viewport: PdfjsViewport, cssScale: number): void {
  const scale = viewport.scale ?? cssScale;
  container.style.setProperty("--scale-factor", String(scale));
  container.style.setProperty("--user-unit", String(viewport.userUnit ?? 1));
  container.style.setProperty("--total-scale-factor", "calc(var(--scale-factor) * var(--user-unit))");
  // pdf.js 的 `TextLayer` 把容器宽高设成 `round(down, 页宽 × 缩放, var(--scale-round-x/y))`。官方 viewer 按设备像素比算这两个值,
  // 因为它的画布 CSS 尺寸取「位图 ÷ 像素比」的分数像素;这里画布 CSS 尺寸恒为整数像素(`pdf-page-canvas.tsx` 取 floor),
  // 所以向下取整到 1px 与画布逐像素一致,devicePixelRatio 1 / 2 / 1.5 下文本层都与画布同大,不需要再按像素比算。
  container.style.setProperty("--scale-round-x", "1px");
  container.style.setProperty("--scale-round-y", "1px");
}

function hitSpan(text: string, active: boolean): HTMLElement {
  const span = document.createElement("span");
  span.className = "easy-pdf-hit";
  span.dataset.part = "pdf-hit";
  if (active) span.dataset.active = "";
  span.textContent = text;
  return span;
}

/** 一个文字项里按段切开,命中段包 `.easy-pdf-hit`。 */
function paintItem(div: HTMLElement, text: string, segments: readonly (PdfHitSegment & { active: boolean })[]): void {
  const fragment = document.createDocumentFragment();
  let cursor = 0;
  for (const segment of [...segments].sort((a, b) => a.start - b.start)) {
    const start = Math.max(cursor, segment.start);
    if (segment.end <= start) continue;
    if (start > cursor) fragment.append(text.slice(cursor, start));
    fragment.append(hitSpan(text.slice(start, segment.end), segment.active));
    cursor = segment.end;
  }
  if (cursor < text.length) fragment.append(text.slice(cursor));
  div.replaceChildren(fragment);
}

/** 先还原上次标过的项,再标本次命中;返回本次标过的项。 */
function paintHits(layer: RenderedLayer, hits: readonly PdfPageHit[], activeIndex: number, painted: ReadonlySet<number>): Set<number> {
  for (const item of painted) {
    const div = layer.divs[item];
    if (div) div.textContent = layer.texts[item] ?? "";
  }
  const byItem = new Map<number, (PdfHitSegment & { active: boolean })[]>();
  for (const hit of hits) {
    for (const segment of hit.segments) {
      const list = byItem.get(segment.item) ?? [];
      list.push({ ...segment, active: hit.index === activeIndex });
      byItem.set(segment.item, list);
    }
  }
  for (const [item, segments] of byItem) {
    const div = layer.divs[item];
    if (div) paintItem(div, layer.texts[item] ?? "", segments);
  }
  return new Set(byItem.keys());
}

/** 画文本层:取文字 → `new TextLayer().render()`;页 / 缩放变化或卸载时取消。文本层失败不影响画布,只是不能选字。 */
function useRenderedLayer(pdfjs: PdfjsLike, page: PdfjsPage, cssScale: number, containerRef: RefObject<HTMLDivElement | null>) {
  const [layer, setLayer] = useState<RenderedLayer | null>(null);
  useEffect(() => {
    const container = containerRef.current;
    // 构造签名为接住真实 pdf.js 类写成了 `never` 参数(见 PdfjsTextLayerClass),这里按实际交入的形状调用。
    const TextLayer = pdfjs.TextLayer as (new (params: PdfjsTextLayerParams) => PdfjsTextLayer) | undefined;
    if (!container || !TextLayer || !page.getTextContent || cssScale <= 0) return;
    let active = true;
    let task: PdfjsTextLayer | null = null;
    const viewport = page.getViewport({ scale: cssScale });
    container.replaceChildren();
    writeScaleVariables(container, viewport, cssScale);
    page
      .getTextContent()
      .then((content) => {
        if (!active) return undefined;
        const current = new TextLayer({ textContentSource: content, container, viewport });
        task = current;
        return current.render().then(() => {
          // pdf.js 每页最多画 MAX_TEXT_DIVS_TO_RENDER(10 万)个文字项,超出的项没有 span:`divs` 可能短于 `texts`,
          // 标命中时按下标取不到 div 的项直接跳过(查找计数仍按全部文字算)。
          if (active) setLayer({ page, divs: [...(current.textDivs ?? [])], texts: pageTextOf(content).items });
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
      task?.cancel();
    };
  }, [pdfjs, page, cssScale, containerRef]);
  return layer?.page === page ? layer : null;
}

/** 当前命中滚到内容区中间:只滚 PdfPreview 的内容区,不用 `scrollIntoView`(它会连页面一起滚)。 */
function revealInViewport(target: HTMLElement): void {
  const viewport = target.closest<HTMLElement>('[data-part="pdf-viewport"]');
  if (!viewport) return;
  const box = viewport.getBoundingClientRect();
  const rect = target.getBoundingClientRect();
  viewport.scrollTop += rect.top - box.top - (viewport.clientHeight - rect.height) / 2;
  if (rect.left < box.left || rect.right > box.right) viewport.scrollLeft += rect.left - box.left - (viewport.clientWidth - rect.width) / 2;
}

/** 文本层:透明文字盖在画布上(可选中、复制),查找命中在其中标出;当前命中跳转后滚进视野。 */
export function PdfTextLayer({ pdfjs, page, cssScale, hits, activeIndex, revealSeq, revealHandled }: PdfTextLayerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const painted = useRef<ReadonlySet<number>>(new Set());
  const layer = useRenderedLayer(pdfjs, page, cssScale, ref);
  useLayoutEffect(() => {
    painted.current = layer ? paintHits(layer, hits, activeIndex, painted.current) : new Set();
  }, [layer, hits, activeIndex]);
  useEffect(() => {
    if (!layer || revealSeq <= revealHandled.current) return;
    const hit = ref.current?.querySelector<HTMLElement>('[data-part="pdf-hit"][data-active]');
    if (!hit) return;
    // 下一帧再滚:连续滚动时父级先把目标页滚到顶(父级副作用晚于子级),再精确落到命中上。
    // 滚了才记为已处理:这一帧内又重画(缩放)而被取消时,新文本层还会补滚。
    const frame = requestAnimationFrame(() => {
      revealHandled.current = revealSeq;
      revealInViewport(hit);
    });
    return () => cancelAnimationFrame(frame);
  }, [layer, revealSeq, revealHandled]);
  return <div ref={ref} className="easy-pdf-text-layer" data-part="pdf-text-layer" />;
}

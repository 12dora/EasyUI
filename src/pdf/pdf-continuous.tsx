"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties, type RefObject } from "react";

import { partId } from "../primitives/test-id";
import { formatPdfLabel } from "./pdf-model";
import { PdfPageCanvas } from "./pdf-page-canvas";
import type { PdfPreviewLabels } from "./pdf-preview-labels";
import { PdfTextLayer, type PdfPageHit } from "./pdf-text-layer";
import type { PdfjsDocument, PdfjsLike, PdfjsPage } from "./pdfjs-like";
import { PAGE_SLOT_ATTRIBUTE, usePageProxies, useScrollPage, useVisiblePages, type PdfPageSizes } from "./use-pdf-pages";

/** 文本层与查找命中:`PdfPreview` 打开 `textLayer` / `find` 时给。 */
export interface PdfTextLayerOptions {
  pdfjs: PdfjsLike;
  pageHits: (page: number) => readonly PdfPageHit[];
  activeIndex: number;
  revealSeq: number;
  revealHandled: { current: number };
}

/** 文本层:未开为 undefined(画布单层);开了但页 / 缩放未就绪为 null(结构先就位)。 */
function textOverlay(text: PdfTextLayerOptions | null, page: PdfjsPage | null, pageNumber: number, cssScale: number) {
  if (!text) return undefined;
  if (!page || cssScale <= 0) return null;
  return <PdfTextLayer pdfjs={text.pdfjs} page={page} cssScale={cssScale} hits={text.pageHits(pageNumber)} activeIndex={text.activeIndex} revealSeq={text.revealSeq} revealHandled={text.revealHandled} />;
}

export interface PdfPageViewProps {
  page: PdfjsPage | null;
  pageNumber: number;
  cssScale: number;
  labels: PdfPreviewLabels;
  text: PdfTextLayerOptions | null;
  testId?: string;
  onError: (error: unknown) => void;
  onDrawn?: () => void;
}

/** 一页的画布(+ 文本层)。单页模式与连续滚动共用。 */
export function PdfPageView({ page, pageNumber, cssScale, labels, text, testId, onError, onDrawn }: PdfPageViewProps) {
  const label = formatPdfLabel(labels.pageLabel, { page: pageNumber });
  return <PdfPageCanvas page={page} cssScale={cssScale} label={label} testId={testId} onError={onError} onDrawn={onDrawn} overlay={textOverlay(text, page, pageNumber, cssScale)} />;
}

export interface PdfContinuousPagesProps {
  doc: PdfjsDocument;
  page: number;
  /** 滚动到某页(当前页变化)时回调。 */
  onPage: (page: number) => void;
  cssScale: number;
  /** 全部页在 scale 1 下的尺寸:占位槽按各页自己的尺寸,未量到的按第 1 页。 */
  sizes: PdfPageSizes;
  viewportRef: RefObject<HTMLDivElement | null>;
  labels: PdfPreviewLabels;
  text: PdfTextLayerOptions | null;
  testId?: string;
  onError: (error: unknown) => void;
  onDrawn?: () => void;
}

/** 滚动位置的锚:当前页 + 内容区顶边落在该页的几分之几(可为负:顶边在页上方的间隙里)。 */
interface ScrollAnchor {
  page: number;
  fraction: number;
}

function slotStyle(pageNumber: number, sizes: PdfPageSizes, cssScale: number): CSSProperties {
  const size = sizes.sizes[pageNumber - 1] ?? sizes.base;
  return { width: Math.floor(size.width * cssScale), height: Math.floor(size.height * cssScale) };
}

function slotOf(viewport: HTMLElement, page: number): HTMLElement | null {
  return viewport.querySelector<HTMLElement>(`[${PAGE_SLOT_ATTRIBUTE}="${page}"]`);
}

function anchorOf(viewport: HTMLElement, page: number): ScrollAnchor | null {
  const slot = slotOf(viewport, page);
  if (!slot || slot.offsetHeight <= 0) return null;
  return { page, fraction: (viewport.scrollTop - slot.offsetTop) / slot.offsetHeight };
}

/** 外部翻页(工具栏、键盘、查找跳转)时把该页滚到顶;滚动自己报出的页不回滚。 */
function useScrollToPage(viewportRef: RefObject<HTMLDivElement | null>, page: number, ready: boolean, anchor: { current: ScrollAnchor | null }) {
  const reported = useRef(1);
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!ready || !viewport || page === reported.current) return;
    reported.current = page;
    const slot = slotOf(viewport, page);
    if (!slot) return;
    viewport.scrollTop = slot.offsetTop - 16;
    anchor.current = anchorOf(viewport, page);
  }, [viewportRef, page, ready, anchor]);
  return reported;
}

/**
 * 缩放 / 适合宽度随容器变宽变窄时停在原处:缩放前记下的锚(当前页 + 页内比例)在新尺寸排好后换算回 scrollTop。
 * 锚在每次滚动报页、每次外部翻页时更新;布局副作用里恢复,画面不闪到别处。
 */
function useKeepPlaceOnScale(viewportRef: RefObject<HTMLDivElement | null>, cssScale: number, anchor: { current: ScrollAnchor | null }) {
  const scaleRef = useRef(cssScale);
  useLayoutEffect(() => {
    const previous = scaleRef.current;
    if (previous === cssScale) return;
    scaleRef.current = cssScale;
    const viewport = viewportRef.current;
    const current = anchor.current;
    if (!viewport || !current || previous <= 0 || cssScale <= 0) return;
    const slot = slotOf(viewport, current.page);
    if (slot) viewport.scrollTop = slot.offsetTop + current.fraction * slot.offsetHeight;
  }, [viewportRef, cssScale, anchor]);
}

/**
 * 连续滚动:全部页上下排开,只给视口附近(上下各一屏)的页取代理、画画布与文本层,其余是同尺寸占位。
 * 滚动时报告当前页(顶边越过视口上方三分之一处的最后一页);缩放时停在原处。
 */
export function PdfContinuousPages(props: PdfContinuousPagesProps) {
  const { doc, page, cssScale, sizes, viewportRef, labels, text, testId, onError, onDrawn } = props;
  const ready = cssScale > 0 && sizes.base.width > 0;
  const visible = useVisiblePages(viewportRef, ready ? doc.numPages : 0, ready);
  const wanted = useMemo(() => [...visible].sort((a, b) => a - b), [visible]);
  const proxies = usePageProxies(doc, wanted, onError);
  const anchor = useRef<ScrollAnchor | null>(null);
  const reported = useScrollToPage(viewportRef, page, ready, anchor);
  useKeepPlaceOnScale(viewportRef, cssScale, anchor);
  useScrollPage(viewportRef, ready, (next) => {
    const viewport = viewportRef.current;
    if (viewport) anchor.current = anchorOf(viewport, next);
    if (next === reported.current) return;
    reported.current = next;
    props.onPage(next);
  });
  const numbers = Array.from({ length: doc.numPages }, (_, index) => index + 1);
  return (
    <div className="flex flex-col items-center gap-4" data-part="pdf-pages" data-test-id={partId(testId, "pages")}>
      {numbers.map((pageNumber) => {
        const proxy = proxies.get(pageNumber);
        return (
          <div key={pageNumber} data-page-slot={pageNumber} className="shrink-0" style={ready ? slotStyle(pageNumber, sizes, cssScale) : undefined} data-test-id={partId(testId, `slot-${pageNumber}`)}>
            {visible.has(pageNumber) && proxy ? (
              <PdfPageView page={proxy} pageNumber={pageNumber} cssScale={cssScale} labels={labels} text={text} testId={partId(testId, `page-${pageNumber}`)} onError={onError} onDrawn={onDrawn} />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

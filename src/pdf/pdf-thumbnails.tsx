"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";

import { partId } from "../primitives/test-id";
import { formatPdfLabel } from "./pdf-model";
import { PdfPageCanvas } from "./pdf-page-canvas";
import type { PdfPreviewLabels } from "./pdf-preview-labels";
import type { PdfjsDocument } from "./pdfjs-like";
import { PAGE_SLOT_ATTRIBUTE, usePageProxies, useVisiblePages, type PdfPageSizes } from "./use-pdf-pages";

/** 缩略图宽(CSS px)。 */
export const PDF_THUMBNAIL_WIDTH = 96;

export interface PdfThumbnailsProps {
  doc: PdfjsDocument;
  page: number;
  onPage: (page: number) => void;
  /** 全部页在 scale 1 下的尺寸:每张缩略图按自己那页的宽度缩放(横版页不会撑出栏),未量到的按第 1 页。 */
  sizes: PdfPageSizes;
  labels: PdfPreviewLabels;
  testId?: string;
  onError: (error: unknown) => void;
}

/** 当前页的缩略图滚进缩略图栏视野(只滚栏本身,不带动页面)。 */
function useRevealCurrent(railRef: RefObject<HTMLElement | null>, page: number) {
  useEffect(() => {
    const rail = railRef.current;
    const item = rail?.querySelector<HTMLElement>(`[${PAGE_SLOT_ATTRIBUTE}="${page}"]`);
    if (!rail || !item) return;
    if (item.offsetTop < rail.scrollTop) rail.scrollTop = item.offsetTop - 8;
    else if (item.offsetTop + item.offsetHeight > rail.scrollTop + rail.clientHeight) rail.scrollTop = item.offsetTop + item.offsetHeight - rail.clientHeight + 8;
  }, [railRef, page]);
}

/**
 * 页面缩略图栏(内容区左侧):点击 / Enter 翻到该页,当前页带 `aria-current="page"`。只画栏里看得见的页。
 */
/** 第 n 页缩略图的 pdfjs scale 与占位高度。 */
function thumbnailGeometry(sizes: PdfPageSizes, pageNumber: number): { scale: number; height: number } {
  const size = sizes.sizes[pageNumber - 1] ?? sizes.base;
  if (size.width <= 0) return { scale: 0, height: 0 };
  const scale = PDF_THUMBNAIL_WIDTH / size.width;
  return { scale, height: Math.floor(size.height * scale) };
}

export function PdfThumbnails({ doc, page, onPage, sizes, labels, testId, onError }: PdfThumbnailsProps) {
  const railRef = useRef<HTMLElement>(null);
  const visible = useVisiblePages(railRef, doc.numPages, sizes.base.width > 0);
  const wanted = useMemo(() => [...visible].sort((a, b) => a - b), [visible]);
  const proxies = usePageProxies(doc, wanted, onError);
  useRevealCurrent(railRef, page);
  const numbers = Array.from({ length: doc.numPages }, (_, index) => index + 1);
  return (
    <nav ref={railRef} aria-label={labels.thumbnails} className="relative w-32 shrink-0 overflow-y-auto border-r border-hairline bg-paper-deep p-2" data-part="pdf-thumbnails" data-test-id={partId(testId, "thumbnails")}>
      <ol className="flex flex-col items-center gap-3">
        {numbers.map((pageNumber) => {
          const label = formatPdfLabel(labels.pageLabel, { page: pageNumber });
          const current = pageNumber === page;
          const { scale, height } = thumbnailGeometry(sizes, pageNumber);
            return (
            <li key={pageNumber} data-page-slot={pageNumber}>
              <button
                type="button"
                aria-label={label}
                aria-current={current ? "page" : undefined}
                onClick={() => onPage(pageNumber)}
                className={`flex flex-col items-center gap-1 rounded-[var(--radius-control)] p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))] ${current ? "bg-ink/[0.08]" : "hover:bg-ink/[0.04]"}`}
                data-test-id={partId(testId, `thumb-${pageNumber}`)}
              >
                <span className="block" style={{ width: PDF_THUMBNAIL_WIDTH, minHeight: height }}>
                  {visible.has(pageNumber) ? <PdfPageCanvas page={proxies.get(pageNumber) ?? null} cssScale={scale} label={label} decorative onError={onError} /> : null}
                </span>
                <span aria-hidden="true" className={`text-caption tabular-nums ${current ? "font-medium text-ink" : "text-ink-soft"}`}>
                  {pageNumber}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

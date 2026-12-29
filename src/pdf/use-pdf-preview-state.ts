"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { isTypingTarget } from "../primitives/typing-target";
import { clampPage, cssScaleOf, effectivePercent, pdfKeyAction, PDF_ZOOM_MAX, PDF_ZOOM_MIN, stepZoom, type PdfKeyAction, type PdfZoom } from "./pdf-model";
import type { PdfjsDocument, PdfjsLike } from "./pdfjs-like";
import { usePdfPage, type PdfDocumentState } from "./use-pdf-document";

/** 受控 / 非受控页码。 */
export function usePageState(pageProp: number | undefined, defaultPage: number, onPageChange?: (page: number) => void) {
  const [inner, setInner] = useState(defaultPage);
  const setPage = useCallback(
    (next: number) => {
      if (pageProp === undefined) setInner(next);
      onPageChange?.(next);
    },
    [pageProp, onPageChange],
  );
  return [pageProp ?? inner, setPage] as const;
}

export function documentOf(state: PdfDocumentState): PdfjsDocument | null {
  return state.status === "ready" ? state.doc : null;
}

/** 打开文档所用的 pdf.js 模块(文本层取它的 `TextLayer`)。 */
export function pdfjsOf(state: PdfDocumentState): PdfjsLike | null {
  return state.status === "ready" ? state.pdfjs : null;
}

function documentFailureOf(state: PdfDocumentState): { error: unknown } | null {
  return state.status === "error" ? { error: state.error } : null;
}

/** 打开失败或取页 / 渲染失败;重试(attempt 递增)后旧失败作废。失败时通知宿主一次。 */
export function useFailure(state: PdfDocumentState, attempt: number, onError?: (error: unknown) => void) {
  const [late, setLate] = useState<{ attempt: number; error: unknown } | null>(null);
  const fail = useCallback((error: unknown) => setLate({ attempt, error }), [attempt]);
  const failure = documentFailureOf(state) ?? (late?.attempt === attempt ? late : null);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  });
  const error = failure?.error;
  const failed = failure !== null;
  useEffect(() => {
    if (failed) onErrorRef.current?.(error);
  }, [failed, error]);
  return { failed, fail };
}

/**
 * 当前页代理 + 缩放(缺省适合宽度)。`basisWidth` > 0 时适合宽度按它算(连续滚动传文档最宽页,
 * 滚到宽窄不同的页缩放不跳);否则按当前页宽。
 */
export function useZoomedPage(doc: PdfjsDocument | null, page: number, width: number, onError: (error: unknown) => void, basisWidth = 0) {
  const [zoom, setZoom] = useState<PdfZoom>({ mode: "fit" });
  const pageResult = usePdfPage(doc, page, onError);
  const fitBasis = basisWidth > 0 ? basisWidth : pageResult.width;
  const percent = effectivePercent(zoom, width, fitBasis);
  return {
    pageProxy: pageResult.page,
    percent,
    cssScale: fitBasis > 0 && pageResult.width > 0 ? cssScaleOf(percent) : 0,
    fit: zoom.mode === "fit",
    canZoomIn: percent < PDF_ZOOM_MAX - 0.5,
    canZoomOut: percent > PDF_ZOOM_MIN + 0.5,
    zoomBy: (direction: "in" | "out") => setZoom({ mode: "manual", percent: stepZoom(percent, direction) }),
    fitWidth: () => setZoom({ mode: "fit" }),
  };
}

/** 翻页到 `next`(钳制到 [1, numPages]);与当前页相同则不通知。 */
export function pageNavigator(page: number, numPages: number, setPage: (page: number) => void) {
  return (next: number) => {
    const target = clampPage(next, numPages);
    if (target !== page) setPage(target);
  };
}

/** 根节点键盘:翻页与缩放;输入框内的按键与文档未就绪时不拦截。 */
export function pdfKeyHandler(enabled: boolean, actions: Record<PdfKeyAction, () => void>) {
  return (event: KeyboardEvent<HTMLElement>) => {
    if (!enabled || isTypingTarget(event.target)) return;
    const action = pdfKeyAction(event.key, { alt: event.altKey, ctrl: event.ctrlKey, meta: event.metaKey });
    if (!action) return;
    event.preventDefault();
    actions[action]();
  };
}

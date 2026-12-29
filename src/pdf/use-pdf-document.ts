"use client";

import { useEffect, useRef, useState } from "react";
import type { PdfjsDocument, PdfjsLike, PdfjsLoadingTask, PdfjsPage, PdfjsResourceOptions, PdfSource } from "./pdfjs-like";

export type PdfDocumentState =
  | { status: "loading" }
  | { status: "ready"; doc: PdfjsDocument; pdfjs: PdfjsLike }
  | { status: "error"; error: unknown };

export interface PdfDocumentOptions {
  source: PdfSource;
  loadPdfjs: () => Promise<PdfjsLike>;
  workerSrc?: string;
  /** pdf.js 资源地址(见 `PdfjsResourceOptions`),打开文档时一并交给 `getDocument`。 */
  resources?: PdfjsResourceOptions;
  /** 递增即重新打开(重试)。 */
  attempt: number;
}

/** pdfjs 会把字节转交给 worker(原 buffer 被分离),每次打开都复制一份,重试仍可用。 */
function bytesOf(data: Uint8Array | ArrayBuffer): Uint8Array {
  return (data instanceof Uint8Array ? data : new Uint8Array(data)).slice();
}

function openDocument(pdfjs: PdfjsLike, source: PdfSource, workerSrc: string | undefined, resources: PdfjsResourceOptions | undefined): PdfjsLoadingTask {
  if (workerSrc && pdfjs.GlobalWorkerOptions && pdfjs.GlobalWorkerOptions.workerSrc !== workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
  }
  const input = "url" in source ? { url: source.url } : { data: bytesOf(source.data) };
  return pdfjs.getDocument({ ...resources, ...input });
}

function sourceKeyOf(source: PdfSource): string | Uint8Array | ArrayBuffer {
  return "url" in source ? source.url : source.data;
}

/**
 * 打开一份 PDF。`url` / `data` 引用或 `attempt` 变化时销毁旧文档重新打开;卸载时销毁加载任务。
 * 加载器与 worker 地址取最新值、不作依赖(宿主内联箭头函数不会触发重开)。
 */
export function usePdfDocument({ source, loadPdfjs, workerSrc, resources, attempt }: PdfDocumentOptions): PdfDocumentState {
  const sourceKey = sourceKeyOf(source);
  const [state, setState] = useState<{ key: unknown; attempt: number; value: PdfDocumentState } | null>(null);
  const latest = useRef({ source, loadPdfjs, workerSrc, resources });
  useEffect(() => {
    latest.current = { source, loadPdfjs, workerSrc, resources };
  });

  useEffect(() => {
    let cancelled = false;
    let task: PdfjsLoadingTask | null = null;
    const settle = (value: PdfDocumentState) => {
      if (!cancelled) setState({ key: sourceKey, attempt, value });
    };
    const { source: current, loadPdfjs: load, workerSrc: worker, resources: assets } = latest.current;
    let loaded: PdfjsLike | null = null;
    load()
      .then((pdfjs) => {
        if (cancelled) return null;
        loaded = pdfjs;
        task = openDocument(pdfjs, current, worker, assets);
        return task.promise;
      })
      .then((doc) => {
        if (doc && loaded) settle({ status: "ready", doc, pdfjs: loaded });
      })
      .catch((error: unknown) => settle({ status: "error", error }));
    return () => {
      cancelled = true;
      void Promise.resolve(task?.destroy()).catch(() => undefined);
    };
  }, [sourceKey, attempt]);

  return state?.key === sourceKey && state.attempt === attempt ? state.value : { status: "loading" };
}

export interface PdfPageResult {
  /** 与当前文档、页码匹配的页;下一页还在取时为 null。 */
  page: PdfjsPage | null;
  /** 最近一次取到的页宽(pdfjs scale 1);取下一页期间沿用,适合宽度不跳。 */
  width: number;
}

/** 取一页的代理与基准宽度。 */
export function usePdfPage(doc: PdfjsDocument | null, pageNumber: number, onError: (error: unknown) => void): PdfPageResult {
  const [state, setState] = useState<{ doc: PdfjsDocument; pageNumber: number; page: PdfjsPage; width: number } | null>(null);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  });

  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    doc
      .getPage(pageNumber)
      .then((page) => {
        if (!cancelled) setState({ doc, pageNumber, page, width: page.getViewport({ scale: 1 }).width });
      })
      .catch((error: unknown) => {
        if (!cancelled) onErrorRef.current(error);
      });
    return () => {
      cancelled = true;
    };
  }, [doc, pageNumber]);

  const matches = state !== null && state.doc === doc && state.pageNumber === pageNumber;
  return { page: matches ? state.page : null, width: state?.doc === doc ? state.width : 0 };
}

"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { canvasPixelRatio } from "./pdf-model";
import type { PdfjsPage } from "./pdfjs-like";

export interface PdfPageCanvasProps {
  /** null:下一页还在取,保留上一张画面,不闪白。 */
  page: PdfjsPage | null;
  /** pdfjs 视口 scale(CSS 尺寸)。 */
  cssScale: number;
  label: string;
  testId?: string;
  onError: (error: unknown) => void;
  /** 画布换上新画面后调(每次渲染完成一次)。 */
  onDrawn?: () => void;
  /** 盖在画布上的层(文本层);给了(含 null)就是 `role="group"`(文本层可读),画布本身对读屏隐藏。 */
  overlay?: ReactNode;
  /** 纯装饰(缩略图):不进读屏,名称由外层按钮给。 */
  decorative?: boolean;
}

const FRAME_CLASS = "mx-auto w-fit min-w-24 bg-white shadow-sm ring-1 ring-hairline";

/** 外框的读屏属性:有文本层 = group(里面的文字可读);纯画布 = img;装饰 = 隐藏。 */
function frameA11y(label: string, overlay: boolean, decorative: boolean) {
  if (decorative) return { "aria-hidden": true as const };
  return { role: overlay ? "group" : "img", "aria-label": label };
}

function isCancelled(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { name?: unknown }).name === "RenderingCancelledException";
}

function createCanvas(page: PdfjsPage, cssScale: number) {
  const cssViewport = page.getViewport({ scale: cssScale });
  const ratio = canvasPixelRatio(cssViewport.width, cssViewport.height, window.devicePixelRatio);
  const viewport = page.getViewport({ scale: cssScale * ratio });
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  canvas.style.width = `${Math.floor(cssViewport.width)}px`;
  canvas.style.height = `${Math.floor(cssViewport.height)}px`;
  canvas.className = "block";
  return { canvas, viewport };
}

/**
 * 单页画布:按设备像素比渲染到新画布,画完再替换旧画布。页面或缩放变化、卸载时取消进行中的渲染任务。
 */
export function PdfPageCanvas({ page, cssScale, label, testId, onError, onDrawn, overlay, decorative = false }: PdfPageCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const onErrorRef = useRef(onError);
  const onDrawnRef = useRef(onDrawn);
  useEffect(() => {
    onErrorRef.current = onError;
    onDrawnRef.current = onDrawn;
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!page || !host || cssScale <= 0) return;
    const { canvas, viewport } = createCanvas(page, cssScale);
    const context = canvas.getContext("2d") ?? undefined;
    const task = page.render({ canvasContext: context, canvas, viewport });
    let active = true;
    task.promise
      .then(() => {
        if (!active) return;
        host.replaceChildren(canvas);
        onDrawnRef.current?.();
      })
      .catch((error: unknown) => {
        if (active && !isCancelled(error)) onErrorRef.current(error);
      });
    return () => {
      active = false;
      task.cancel();
    };
  }, [page, cssScale]);

  // 给了 overlay(含 null:文本层还没就绪)就固定两层结构,画布宿主节点不随文本层出现 / 消失而换掉。
  const layered = overlay !== undefined;
  const a11y = frameA11y(label, layered, decorative);
  if (!layered) return <div ref={hostRef} {...a11y} className={FRAME_CLASS} data-test-id={testId} />;
  return (
    <div {...a11y} className={`relative ${FRAME_CLASS}`} data-test-id={testId}>
      <div ref={hostRef} aria-hidden="true" />
      {overlay}
    </div>
  );
}

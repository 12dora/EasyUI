/**
 * `@easy-enterprise/ui/pdf` — PDF 预览外框 `PdfPreview`(翻页 / 缩放 / 适合宽度 / 触屏横滑翻页;可选文本层、查找、
 * 连续滚动、缩略图)。不依赖 `pdfjs-dist`:宿主注入 `loadPdfjs` 与 `workerSrc`,库只按 `PdfjsLike` 结构调用。不进根入口。
 */
export { PdfPreview, type PdfPreviewActionsContext, type PdfPreviewProps, type PdfScrollMode } from "./pdf-preview";
export {
  compactText,
  findInDocument,
  findInPage,
  pageTextOf,
  stepMatch,
  type PdfFindHit,
  type PdfHitSegment,
  type PdfPageText,
} from "./pdf-find-model";
export { PDF_PREVIEW_LABEL_CATALOG, type PdfPreviewLabels } from "./pdf-preview-labels";
export { swipeDirection } from "./use-pdf-reading";
export {
  canvasPixelRatio,
  clampPage,
  cssScaleOf,
  effectivePercent,
  fitWidthPercent,
  pdfKeyAction,
  stepZoom,
  PDF_MAX_CANVAS_PIXELS,
  PDF_ZOOM_MAX,
  PDF_ZOOM_MIN,
  type PdfKeyAction,
  type PdfZoom,
} from "./pdf-model";
export type {
  PdfjsDocument,
  PdfjsGetDocumentParams,
  PdfjsLike,
  PdfjsLoadingTask,
  PdfjsPage,
  PdfjsRenderParams,
  PdfjsRenderTask,
  PdfjsResourceOptions,
  PdfjsTextContent,
  PdfjsTextItem,
  PdfjsTextLayer,
  PdfjsTextLayerClass,
  PdfjsTextLayerParams,
  PdfjsViewport,
  PdfSource,
} from "./pdfjs-like";

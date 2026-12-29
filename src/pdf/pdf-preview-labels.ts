/**
 * PdfPreview 的双语默认文案(纯数据)。`pageCounter` 含 `{page}` `{pages}`,`pageLabel` 含 `{page}`,
 * `matchCounter` 含 `{current}` `{total}`,`matchTotal` 含 `{total}`。
 */
import type { BilingualLabels } from "../label-locale";

export interface PdfPreviewLabels {
  /** 外框(可聚焦区域)的读屏名称。 */
  previewLabel: string;
  /** 工具栏的 aria-label。 */
  toolbarLabel: string;
  prevPage: string;
  nextPage: string;
  /** 页码,含 `{page}` `{pages}`。 */
  pageCounter: string;
  zoomIn: string;
  zoomOut: string;
  fitWidth: string;
  /** 工具栏「全屏」按钮(未全屏时)。 */
  fullscreen: string;
  /** 工具栏「退出全屏」按钮(全屏中)。 */
  exitFullscreen: string;
  /** 画布的读屏名称,含 `{page}`。 */
  pageLabel: string;
  loading: string;
  failed: string;
  retry: string;
  /** 工具栏「查找」按钮。 */
  find: string;
  /** 查找框的读屏名与占位文字。 */
  findInput: string;
  prevMatch: string;
  nextMatch: string;
  /** 已定位:「3/27」。 */
  matchCounter: string;
  /** 未定位:「27 处」。 */
  matchTotal: string;
  noMatches: string;
  /** 还在逐页取文字、尚无命中。 */
  searching: string;
  closeFind: string;
  /** 缩略图栏的读屏名。 */
  thumbnails: string;
}

const zhCN = {
  previewLabel: "PDF 预览",
  toolbarLabel: "PDF 工具栏",
  prevPage: "上一页",
  nextPage: "下一页",
  pageCounter: "{page} / {pages}",
  zoomIn: "放大",
  zoomOut: "缩小",
  fitWidth: "适合宽度",
  fullscreen: "全屏",
  exitFullscreen: "退出全屏",
  pageLabel: "第 {page} 页",
  loading: "正在打开 PDF",
  failed: "无法打开 PDF",
  retry: "重试",
  find: "查找",
  findInput: "在文档中查找",
  prevMatch: "上一个",
  nextMatch: "下一个",
  matchCounter: "{current}/{total}",
  matchTotal: "{total} 处",
  noMatches: "无匹配",
  searching: "正在查找",
  closeFind: "关闭查找",
  thumbnails: "页面缩略图",
} satisfies PdfPreviewLabels;

const en = {
  previewLabel: "PDF preview",
  toolbarLabel: "PDF toolbar",
  prevPage: "Previous page",
  nextPage: "Next page",
  pageCounter: "{page} / {pages}",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  fitWidth: "Fit width",
  fullscreen: "Full screen",
  exitFullscreen: "Exit full screen",
  pageLabel: "Page {page}",
  loading: "Opening PDF",
  failed: "Could not open PDF",
  retry: "Retry",
  find: "Find",
  findInput: "Find in document",
  prevMatch: "Previous",
  nextMatch: "Next",
  matchCounter: "{current}/{total}",
  matchTotal: "{total} matches",
  noMatches: "No matches",
  searching: "Searching",
  closeFind: "Close find",
  thumbnails: "Page thumbnails",
} satisfies PdfPreviewLabels;

export const PDF_PREVIEW_LABEL_CATALOG: BilingualLabels<PdfPreviewLabels> = { name: "pdf-preview", "zh-CN": zhCN, en };

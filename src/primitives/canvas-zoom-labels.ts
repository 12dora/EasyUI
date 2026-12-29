/**
 * CanvasZoomBar 的双语默认文案(纯数据,服务端也可 import)。
 */
import type { BilingualLabels } from "../label-locale";

export interface CanvasZoomLabels {
  /** 缩放工具栏的 aria-label。 */
  toolbar: string;
  zoomIn: string;
  zoomOut: string;
  fit: string;
}

const zhCN = {
  toolbar: "画布缩放",
  zoomIn: "放大",
  zoomOut: "缩小",
  fit: "适配画布",
} satisfies CanvasZoomLabels;

const en = {
  toolbar: "Canvas zoom",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  fit: "Fit canvas",
} satisfies CanvasZoomLabels;

export const CANVAS_ZOOM_LABEL_CATALOG: BilingualLabels<CanvasZoomLabels> = { name: "canvasZoom", "zh-CN": zhCN, en };

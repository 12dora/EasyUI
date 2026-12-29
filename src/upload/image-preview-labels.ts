/**
 * ImagePreview / ProtectedImageGallery 的双语默认文案(纯数据, 服务端也可 import)。宿主可用 `labels` 逐键覆盖。
 */
import { DOWNLOAD_RESULT_LABEL_CATALOG, type DownloadResultLabels } from "../export/download-result-labels";
import type { BilingualLabels } from "../label-locale";

export interface ImagePreviewLabels extends DownloadResultLabels {
  /** 预览层的读屏名(当前图片没有 alt 时)。 */
  title: string;
  close: string;
  prev: string;
  next: string;
  zoomIn: string;
  zoomOut: string;
  rotate: string;
  download: string;
  /** 当前图片取不到时的提示。 */
  failed: string;
  /** 预览组件分包加载失败(断网 / 部署后旧分包)的提示。 */
  loadFailed: string;
  /** 页码,`current` 从 1 起。 */
  counter: (current: number, total: number) => string;
  /** ProtectedImageGallery 缩略图按钮的读屏名,`alt` 可能为空。 */
  view: (alt: string) => string;
}

const counter = (current: number, total: number) => `${current} / ${total}`;

const zhCN: ImagePreviewLabels = {
  title: "图片预览",
  close: "关闭",
  prev: "上一张",
  next: "下一张",
  zoomIn: "放大",
  zoomOut: "缩小",
  rotate: "旋转",
  download: "下载",
  ...DOWNLOAD_RESULT_LABEL_CATALOG["zh-CN"],
  failed: "图片加载失败",
  loadFailed: "图片预览加载失败，请刷新后重试",
  counter,
  view: (alt) => (alt ? `查看大图：${alt}` : "查看大图"),
};

const en: ImagePreviewLabels = {
  title: "Image preview",
  close: "Close",
  prev: "Previous",
  next: "Next",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  rotate: "Rotate",
  download: "Download",
  ...DOWNLOAD_RESULT_LABEL_CATALOG.en,
  failed: "Image failed to load",
  loadFailed: "Image preview failed to load. Refresh and try again.",
  counter,
  view: (alt) => (alt ? `View ${alt}` : "View image"),
};

export const IMAGE_PREVIEW_LABEL_CATALOG: BilingualLabels<ImagePreviewLabels> = { name: "imagePreview", "zh-CN": zhCN, en };

/**
 * `@easy-enterprise/ui/upload/preview`:图片预览(`ImagePreview` / `ProtectedImageGallery`)。
 * 实现是 antd `Image.PreviewGroup`(按需分包,第一次打开才加载),所以本入口需要宿主装 antd(peer)并在
 * `EasyAntdProvider` 内渲染:遮罩 / 工具条的主题类要压过 antd 的样式,靠的是 Provider 把 antd 包进 `@layer antd`。
 * 只用 `ProtectedImage` / 上传工具的宿主继续从 `./upload` 引入,那里不牵连 antd。
 */
export { ImagePreview } from "./image-preview";
export type { ImagePreviewItem, ImagePreviewProps } from "./image-preview";
export { ProtectedImageGallery } from "./protected-image-gallery";
export type { ProtectedImageGalleryProps } from "./protected-image-gallery";
export { IMAGE_PREVIEW_LABEL_CATALOG } from "./image-preview-labels";
export type { ImagePreviewLabels } from "./image-preview-labels";

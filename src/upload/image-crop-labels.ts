/**
 * ImageCropDialog 的双语默认文案(纯数据,服务端也可 import)。宿主可用 `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface ImageCropLabels {
  /** 对话框标题。 */
  title: string;
  /** 确定 / 取消。 */
  confirm: string;
  cancel: string;
  /** 缩放滑块的读屏名。 */
  zoom: string;
  /** 比例切换组的读屏名。 */
  aspect: string;
  /** 「自由」比例(按原图比例)。 */
  aspectFree: string;
  rotateLeft: string;
  rotateRight: string;
  /** 裁剪框的读屏名(含键盘操作说明)。 */
  area: string;
  /** 图片解码 / 裁剪组件尚未就绪时点确定的提示。 */
  preparing: string;
  /** 裁剪组件分包加载失败。 */
  loadFailed: string;
  /** 浏览器解码不了这张图(文件损坏、扩展名与内容不符、HEIC 等)。 */
  decodeFailed: string;
  /** 编码失败(画布不可用、图片跨域等)。 */
  encodeFailed: string;
  /** 压到最小仍超过字节上限。 */
  tooLarge: string;
}

const zhCN = {
  title: "裁剪图片",
  confirm: "确认",
  cancel: "取消",
  zoom: "缩放",
  aspect: "裁剪比例",
  aspectFree: "原图比例",
  rotateLeft: "向左旋转",
  rotateRight: "向右旋转",
  area: "裁剪区域，方向键移动图片",
  preparing: "正在加载图片",
  loadFailed: "裁剪组件加载失败，请刷新后重试",
  decodeFailed: "无法读取这张图片，请换一张图片",
  encodeFailed: "图片处理失败，请换一张图片",
  tooLarge: "裁剪后的图片超过大小上限，请缩小范围或换一张图片",
} satisfies ImageCropLabels;

const en = {
  title: "Crop image",
  confirm: "OK",
  cancel: "Cancel",
  zoom: "Zoom",
  aspect: "Aspect ratio",
  aspectFree: "Original",
  rotateLeft: "Rotate left",
  rotateRight: "Rotate right",
  area: "Crop area, use arrow keys to move the image",
  preparing: "Loading image",
  loadFailed: "The cropper failed to load. Refresh and try again.",
  decodeFailed: "This image cannot be read. Try another image.",
  encodeFailed: "The image could not be processed. Try another image.",
  tooLarge: "The cropped image exceeds the size limit. Crop a smaller area or use another image.",
} satisfies ImageCropLabels;

export const IMAGE_CROP_LABEL_CATALOG: BilingualLabels<ImageCropLabels> = { name: "imageCrop", "zh-CN": zhCN, en };

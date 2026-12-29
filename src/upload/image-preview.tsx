"use client";

/**
 * 图片预览(灯箱):受控打开 / 当前张,放大 / 缩小 / 旋转 / 前后切换。实现是 antd `Image.PreviewGroup`,
 * 经 `@easy-enterprise/ui/upload/preview` 入口提供(需 antd 与 `EasyAntdProvider`);第一次打开才拉取分包。
 * 受保护的图片(`attachment:<id>`、接口路径)与 `ProtectedImage` 同一套 `load` / `cache`:
 * 打开期间持有当前张与相邻张的 blob URL,离开这个窗口即释放,关闭全部释放。
 */
import { useState } from "react";

import type { UiLocale } from "../label-locale";
import type { MotionProp } from "../motion-policy";
import { lazyPart } from "../primitives/lazy-part";
import { toast } from "../toast";
import { useDefaultLabels } from "../use-default-labels";
import type { DisplayUrlCache } from "./display-url-cache";
import { IMAGE_PREVIEW_LABEL_CATALOG, type ImagePreviewLabels } from "./image-preview-labels";

export interface ImagePreviewItem {
  /** 同 `ProtectedImage.src`:`attachment:<id>`、接口路径, 或 http(s) / data / blob(直接显示)。 */
  src: string;
  /** 读屏名, 同时是预览层的可访问名称。 */
  alt: string;
  /** 下载文件名(可选);缺省退回 `alt`,再退回带扩展名的通用名。 */
  downloadName?: string;
  /** 自定义下载(如服务端签名下载路由、钉钉唤起外部浏览器);缺省走内置下载。 */
  download?: () => void | Promise<void>;
}

export interface ImagePreviewProps {
  items: readonly ImagePreviewItem[];
  open: boolean;
  /** 关闭按钮、点遮罩、Esc 时以 `false` 调用。 */
  onOpenChange: (open: boolean) => void;
  /** 当前张(从 0 起);不传时组件自己记, 每次打开从上次的位置开始。 */
  current?: number;
  /** 前后切换(按钮 / ← →)时调用。 */
  onChange?: (index: number) => void;
  /** 同 `ProtectedImage.load`(含 `signal`):非直连 src 时必传。 */
  load?: (idOrSrc: string, signal: AbortSignal) => Promise<Blob>;
  /** 同 `ProtectedImage.cache`, 缺省为共享缓存;必须是稳定实例。 */
  cache?: DisplayUrlCache;
  labels?: Partial<ImagePreviewLabels>;
  locale?: UiLocale;
  /** 打开 / 关闭的淡入淡出;缺省跟随 MotionPolicy, 系统减少动态时恒关。 */
  motion?: MotionProp;
  /** 预览层容器的 `data-test-id`;子节点派生 `-close` / `-prev` / `-next` / `-zoom-in` / `-zoom-out` / `-rotate` / `-download` / `-counter` / `-pending` / `-failed`。 */
  testId?: string;
}

/** 内部:分包加载失败时提示并通知外层卸载, 下次打开重新挂载(lazyPart 按挂载重试一次)。 */
type LazyImagePreviewProps = ImagePreviewProps & { onLoadFailure: () => void; loadFailedLabel: string };

const LazyImagePreview = /* @__PURE__ */ lazyPart<LazyImagePreviewProps>(() => import("./image-preview-impl").then((module) => module.ImagePreviewImpl), {
  fallback: () => null,
  onFailure: (_error, props) => {
    // 预览是浮层、不占版面:不提示的话点缩略图像是没反应
    toast.error(props.loadFailedLabel);
    props.onLoadFailure();
  },
});

export function ImagePreview(props: ImagePreviewProps) {
  const { loadFailed } = useDefaultLabels(IMAGE_PREVIEW_LABEL_CATALOG, props.labels, props.locale);
  // 第一次打开才挂载(才拉取分包);之后一直挂着, 关闭动画照常播完。
  const [used, setUsed] = useState(props.open);
  if (props.open && !used) setUsed(true);
  if (!used) return null;
  // 分包取不到(断网 / 部署后旧 chunk):退回关闭态并卸载, 下次打开再试。
  const onLoadFailure = () => {
    setUsed(false);
    props.onOpenChange(false);
  };
  return <LazyImagePreview {...props} onLoadFailure={onLoadFailure} loadFailedLabel={loadFailed} />;
}

"use client";

/**
 * ImagePreview 的实现(按需分包,只经 `image-preview.tsx` 的 lazyPart 加载):antd `Image.PreviewGroup` 受控,
 * 只用 `items`(不渲染 antd 缩略图,缩略图是 ProtectedImage)。须在 `EasyAntdProvider` 内:antd 样式在 `@layer antd`,
 * 下面的主题工具类才压得住。
 * - Esc 走库的层栈(useEscapeCapture):捕获阶段消费后 antd 自己的 Esc 收不到,盖在 Dialog 上时先关预览。
 * - 遮罩 / 关闭按钮 / 工具条经语义 classNames 用主题 token 着色(深色模式跟随);操作按钮自绘,带文案与 testId。
 * - 减少动态 / MotionPolicy none 时 `motionName=""`(rc-motion 不播)。
 */
import { Image } from "antd";
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";

import { downloadFromUrl } from "../export/download";
import { reportDownloadResult } from "../export/report-download";
import { Icon } from "../icons/icon";
import { useMotion } from "../motion-policy";
import { useEscapeCapture } from "../primitives/escape-capture";
import { Skeleton } from "../primitives/skeleton";
import { partId } from "../primitives/test-id";
import { usePublicZone } from "../public-zone/context";
import { toast } from "../toast";
import { useDefaultLabels } from "../use-default-labels";
import type { ImagePreviewItem, ImagePreviewProps } from "./image-preview";
import { PREVIEW_MAX_SCALE, PREVIEW_MIN_SCALE, PreviewActions, type PreviewActionInfo } from "./image-preview-actions";
import { usePreviewContainer, usePreviewImageLoaded, usePreviewSwitchLabels } from "./image-preview-dom";
import { IMAGE_PREVIEW_LABEL_CATALOG, type ImagePreviewLabels } from "./image-preview-labels";
import { useSlideUrls, type SlideState } from "./image-preview-slides";
import { imageFileName, inferMimeType } from "./inspect-file";
import { getDefaultDisplayUrlCache } from "./protected-image";

/** 遮罩 / 关闭按钮的主题色(工具类层在 EasyAntdProvider 的 `@layer antd` 之后,不用 `!`)。 */
const POPUP_CLASS_NAMES = {
  mask: "bg-overlay-scrim/80",
  close: "bg-paper text-ink shadow-overlay hover:bg-paper-subtle",
};

function clampIndex(index: number, count: number): number {
  if (count === 0) return 0;
  return Math.min(Math.max(0, Math.floor(index)), count - 1);
}

function srcMime(src: string, blobMime: string | undefined): string {
  const text = src.trim();
  const data = /^data:([^;,]+)/i.exec(text);
  const path = text.split(/[?#]/)[0] ?? "";
  return inferMimeType(path, blobMime || data?.[1]);
}

function slideDownloadName(item: ImagePreviewItem | undefined, blobMime: string | undefined): string {
  const base = item?.downloadName?.trim() || item?.alt.trim() || "image";
  return imageFileName({ name: base, type: srcMime(item?.src ?? "", blobMime) });
}

function downloadSlide(item: ImagePreviewItem, url: string, stateMime: string | undefined, labels: ImagePreviewLabels): void {
  if (item.download) {
    Promise.resolve()
      .then(() => item.download?.())
      .catch(() => {
        toast.error(labels.downloadFailed);
      });
    return;
  }
  void downloadFromUrl(url, (blob) => slideDownloadName(item, blob?.type || stateMime)).then((result) => {
    reportDownloadResult(result, labels);
  });
}

interface SlideBodyProps {
  state: SlideState;
  node: ReactElement;
  alt: string;
  labels: ImagePreviewLabels;
  testId?: string;
}

/** 当前张:取到前显示库的骨架,取不到显示提示;取到后才是 antd 的可缩放图片。 */
function SlideBody({ state, node, alt, labels, testId }: SlideBodyProps): ReactNode {
  if (state.status === "ready") return node;
  if (state.status === "pending") {
    return (
      <span role="img" aria-label={alt || labels.title} aria-busy="true" className="block h-64 w-96 max-w-full" data-test-id={partId(testId, "pending")}>
        <Skeleton shape="rect" width="100%" height="100%" radius="surface" />
      </span>
    );
  }
  return (
    <span className="rounded-md bg-paper px-3 py-2 text-body text-ink-soft shadow-overlay" data-test-id={partId(testId, "failed")}>
      {labels.failed}
    </span>
  );
}

/** 还没取到 / 取不到的张交给 antd 的占位图(1×1 透明),不传空 src;画面上由 `imageRender` 换成骨架 / 失败提示。 */
const SLIDE_PLACEHOLDER = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/** 受控 / 非受控当前张;受控值越界(图集缩短)时按夹紧后的值通知宿主,宿主状态不会和画面脱节。 */
function useCurrentIndex(current: number | undefined, count: number, onChange: ImagePreviewProps["onChange"]): [number, (next: number) => void] {
  const [inner, setInner] = useState(0);
  const change = (next: number) => {
    setInner(next);
    onChange?.(next);
  };
  const clamped = clampIndex(current ?? inner, count);
  const notify = useRef(onChange);
  useEffect(() => {
    notify.current = onChange;
  });
  useEffect(() => {
    if (current !== undefined && clamped !== current) notify.current?.(clamped);
  }, [current, clamped]);
  return [clamped, change];
}

export function ImagePreviewImpl({ items, open, onOpenChange, current, onChange, load, cache, labels, locale, motion, testId }: ImagePreviewProps) {
  const l = useDefaultLabels(IMAGE_PREVIEW_LABEL_CATALOG, labels, locale);
  const [index, change] = useCurrentIndex(current, items.length, onChange);
  const sources = useMemo(() => items.map((item) => item.src), [items]);
  const slideOf = useSlideUrls({ sources, open, index, load, cache: cache ?? getDefaultDisplayUrlCache() });
  const close = () => onOpenChange(false);
  useEscapeCapture(open, close);
  const container = usePreviewContainer(open, testId);
  usePreviewSwitchLabels(container, open, l, testId);
  const animated = useMotion("enter", motion) !== null;
  // 外网模式不给下载(服务端同样拒绝下载接口);预览本身照常。
  const downloadHidden = usePublicZone();
  const currentItem = items[index];
  const currentState = slideOf(currentItem?.src ?? "");
  const activeUrl = open && currentState.status === "ready" ? currentState.url : "";
  const canDownload = usePreviewImageLoaded(container, activeUrl);
  if (!container) return null;
  const slides = items.map((item) => {
    const state = slideOf(item.src);
    return { src: state.status === "ready" ? state.url : SLIDE_PLACEHOLDER, alt: item.alt };
  });
  const downloadCurrent = () => {
    if (!canDownload || !currentItem || !activeUrl) return;
    const stateMime = currentState.status === "ready" ? currentState.mime : undefined;
    downloadSlide(currentItem, activeUrl, stateMime, l);
  };
  const preview = {
    open,
    current: index,
    alt: currentItem?.alt || l.title,
    getContainer: () => container,
    minScale: PREVIEW_MIN_SCALE,
    maxScale: PREVIEW_MAX_SCALE,
    onOpenChange: (next: boolean) => {
      if (!next) close();
    },
    onChange: change,
    closeIcon: <Icon glyph="x" size={20} />,
    countRender: (n: number, total: number) => (total > 1 ? <span data-test-id={partId(testId, "counter")}>{l.counter(n, total)}</span> : null),
    imageRender: (node: ReactElement, info: { current?: number }) => {
      const item = items[info.current ?? index];
      return <SlideBody state={slideOf(item?.src ?? "")} node={node} alt={item?.alt ?? ""} labels={l} testId={testId} />;
    },
    actionsRender: (_node: ReactElement, info: PreviewActionInfo) => (
      <PreviewActions info={info} labels={l} canDownload={canDownload} onDownload={downloadHidden ? undefined : downloadCurrent} testId={testId} />
    ),
    ...(animated ? {} : { motionName: "" }),
  };
  return <Image.PreviewGroup items={slides} preview={preview} classNames={{ popup: POPUP_CLASS_NAMES }} />;
}

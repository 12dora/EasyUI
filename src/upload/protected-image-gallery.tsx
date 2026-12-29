"use client";

/**
 * 受保护图片的缩略图组:缩略图是 `ProtectedImage`,点击 / Enter 在该张打开 `ImagePreview`。
 * 缩略图与预览共用同一 `load` / `cache`:同一附件只取一次, 预览关闭后缩略图的引用照常保留。
 */
import { useState } from "react";

import type { UiLocale } from "../label-locale";
import type { MotionProp } from "../motion-policy";
import { partId } from "../primitives/test-id";
import { useDefaultLabels } from "../use-default-labels";
import type { DisplayUrlCache } from "./display-url-cache";
import { ImagePreview, type ImagePreviewItem } from "./image-preview";
import { IMAGE_PREVIEW_LABEL_CATALOG, type ImagePreviewLabels } from "./image-preview-labels";
import { ProtectedImage } from "./protected-image";

export interface ProtectedImageGalleryProps {
  items: readonly ImagePreviewItem[];
  /** 同 `ProtectedImage.load`。 */
  load?: (idOrSrc: string, signal: AbortSignal) => Promise<Blob>;
  /** 同 `ProtectedImage.cache`;必须是稳定实例。 */
  cache?: DisplayUrlCache;
  /** 缩略图尺寸与裁切, 缺省 `h-20 w-20 object-cover`。 */
  thumbClassName?: string;
  className?: string;
  /** 预览与缩略图按钮的文案。 */
  labels?: Partial<ImagePreviewLabels>;
  locale?: UiLocale;
  motion?: MotionProp;
  /** 根节点;缩略图按钮 `-thumb-<i>`, 预览层 `-preview`(其子部件见 ImagePreview)。 */
  testId?: string;
}

const THUMB_CLASS = "h-20 w-20 object-cover";

export function ProtectedImageGallery({ items, load, cache, thumbClassName = THUMB_CLASS, className = "", labels, locale, motion, testId }: ProtectedImageGalleryProps) {
  const l = useDefaultLabels(IMAGE_PREVIEW_LABEL_CATALOG, labels, locale);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(0);
  const openAt = (index: number) => {
    setCurrent(index);
    setOpen(true);
  };
  return (
    <>
      <ul className={`flex flex-wrap gap-2 ${className}`.trim()} data-test-id={testId}>
        {items.map((item, index) => (
          <li key={`${index}:${item.src}`}>
            <button
              type="button"
              aria-label={l.view(item.alt)}
              onClick={() => openAt(index)}
              data-test-id={partId(testId, `thumb-${index}`)}
              className="block overflow-hidden rounded-md border border-hairline bg-paper-subtle hover:border-hairline-strong"
            >
              <ProtectedImage src={item.src} alt={item.alt} load={load} cache={cache} className={thumbClassName} retry={false} />
            </button>
          </li>
        ))}
      </ul>
      <ImagePreview
        items={items}
        open={open}
        onOpenChange={setOpen}
        current={current}
        onChange={setCurrent}
        load={load}
        cache={cache}
        labels={labels}
        locale={locale}
        motion={motion}
        testId={partId(testId, "preview")}
      />
    </>
  );
}

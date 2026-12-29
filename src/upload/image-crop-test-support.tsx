"use client";

/**
 * 裁剪相关测试替身(不随包发布):
 * - `passThroughCropModule`:`vi.mock("../upload/image-crop-dialog", ...)`,打开即把原图当作裁剪结果交出
 *   —— 表单类测试只关心「选图 → 写入」,不关心裁剪画布;
 * - `fakeCropperModule`:`vi.mock("react-easy-crop", ...)`,测对话框本身。
 */
import { useEffect, useImperativeHandle, useRef, type Ref } from "react";

import type { CropArea } from "./crop-to-blob";
import type { ImageCropDialogProps } from "./image-crop-dialog";

/** 每次打开时收到的 props,供断言(比例、输出上限等)。 */
export const passThroughCropCalls: ImageCropDialogProps[] = [];

export function PassThroughCropDialog(props: ImageCropDialogProps) {
  const { open, image, onCropped, testId } = props;
  useEffect(() => {
    if (!open || !(image instanceof Blob)) return;
    passThroughCropCalls.push(props);
    void onCropped(image);
    // 只在打开 / 换图时交出一次
  }, [open, image]);
  return open ? <div data-test-id={testId} /> : null;
}

export const passThroughCropModule = { ImageCropDialog: PassThroughCropDialog };

/** 替身裁剪库回报的裁剪框(源图像素)。 */
export const FAKE_CROP_AREA: CropArea = { x: 10, y: 20, width: 300, height: 300 };

interface FakeCropperProps {
  image?: string;
  aspect: number;
  rotation: number;
  zoom: number;
  cropShape: string;
  disableAutomaticStylesInjection?: boolean;
  cropperProps?: Record<string, unknown>;
  mediaProps?: { onError?: () => void };
  ref?: Ref<{ containerRef: HTMLDivElement | null; computeSizes: () => void }>;
  onMediaLoaded?: (size: { width: number; height: number; naturalWidth: number; naturalHeight: number }) => void;
  onCropComplete?: (percent: CropArea, pixels: CropArea) => void;
}

/**
 * react-easy-crop 替身(`vi.mock("react-easy-crop", ...)`):happy-dom 没有布局尺寸,真组件算不出裁剪框。
 * 原图按 800×400 回报;比例 / 旋转 / 缩放变化即回报 `FAKE_CROP_AREA`;收到的 props 写在裁剪框属性上供断言。
 * 地址里含 `FAKE_CROP_BROKEN` 时模拟解码失败(触发 `<img>` error),含 `FAKE_CROP_PENDING` 时一直不加载完。
 */
export const FAKE_CROP_BROKEN = "fake-broken";
export const FAKE_CROP_PENDING = "fake-pending";
/** 舞台调用 `computeSizes()`(重量尺寸)的次数。 */
export const fakeCropperMeasures = { count: 0 };

export function FakeCropper(props: FakeCropperProps) {
  const { image = "", aspect, rotation, zoom, onCropComplete, onMediaLoaded } = props;
  const loads = !image.includes(FAKE_CROP_BROKEN) && !image.includes(FAKE_CROP_PENDING);
  const root = useRef<HTMLDivElement>(null);
  useImperativeHandle(props.ref, () => ({
    get containerRef() {
      return root.current;
    },
    computeSizes: () => {
      fakeCropperMeasures.count += 1;
    },
  }));
  useEffect(() => {
    if (image.includes(FAKE_CROP_BROKEN)) props.mediaProps?.onError?.();
    else if (loads) onMediaLoaded?.({ width: 800, height: 400, naturalWidth: 800, naturalHeight: 400 });
  }, []);
  useEffect(() => {
    if (loads) onCropComplete?.(FAKE_CROP_AREA, FAKE_CROP_AREA);
  }, [aspect, rotation, zoom]);
  return (
    <div
      ref={root}
      {...props.cropperProps}
      data-src={props.image}
      data-aspect={String(aspect)}
      data-rotation={String(rotation)}
      data-zoom={String(zoom)}
      data-shape={props.cropShape}
      data-no-inject={String(Boolean(props.disableAutomaticStylesInjection))}
    />
  );
}

export const fakeCropperModule = { default: FakeCropper };

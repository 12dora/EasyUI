"use client";

/**
 * 裁剪舞台(内部模块,经 lazyPart 按需加载):react-easy-crop 的薄封装。
 * 样式不自动注入 `<style>`(CSP 宿主无需 nonce):CSS 由本模块静态引入,随懒加载分包一起下载,不进 theme.css。
 * 对话框入场有缩放动画:动画期间量到的是变换后的尺寸,祖先的动画 / 过渡结束后重量一次,裁剪框与导出区域才一致。
 */
import { useEffect, useRef, useState, type HTMLAttributes, type ImgHTMLAttributes, type RefObject } from "react";
import Cropper, { type Area, type MediaSize, type Point } from "react-easy-crop";
import "react-easy-crop/react-easy-crop.css";

import type { CropArea } from "./crop-to-blob";

export interface ImageCropStageProps {
  /** 图片地址(对话框把 Blob 转成对象 URL 传入)。 */
  src: string;
  /** 固定比例;`null` = 跟随原图比例(旋转 90° 时宽高互换)。 */
  aspect: number | null;
  cropShape: "rect" | "round";
  zoom: number;
  rotation: number;
  minZoom: number;
  maxZoom: number;
  onZoomChange: (zoom: number) => void;
  onAreaChange: (area: CropArea) => void;
  /** 浏览器解码不了图片(`<img>` error)。 */
  onMediaError: () => void;
  /** 裁剪框读屏名。 */
  areaLabel: string;
  testId?: string;
}

/** 原图比例(按旋转换算);未加载时按 1。 */
export function naturalAspect(media: Pick<MediaSize, "naturalWidth" | "naturalHeight"> | null, rotation: number): number {
  if (!media || !media.naturalWidth || !media.naturalHeight) return 1;
  const quarter = Math.abs(Math.round(rotation / 90)) % 2 === 1;
  return quarter ? media.naturalHeight / media.naturalWidth : media.naturalWidth / media.naturalHeight;
}

type DataAttrs = Record<`data-${string}`, string | undefined>;

/** 包住舞台的祖先(对话框面板)动画 / 过渡结束时重量尺寸;舞台自己的 ResizeObserver 看不到 transform 变化。 */
function useRemeasureAfterEnter(cropperRef: RefObject<Cropper | null>): void {
  useEffect(() => {
    const remeasure = (event: Event) => {
      const cropper = cropperRef.current;
      const container = cropper?.containerRef;
      if (cropper && container && event.target instanceof Node && event.target.contains(container)) cropper.computeSizes();
    };
    document.addEventListener("animationend", remeasure, true);
    document.addEventListener("transitionend", remeasure, true);
    return () => {
      document.removeEventListener("animationend", remeasure, true);
      document.removeEventListener("transitionend", remeasure, true);
    };
  }, [cropperRef]);
}

export function ImageCropStage({ src, aspect, cropShape, zoom, rotation, minZoom, maxZoom, onZoomChange, onAreaChange, onMediaError, areaLabel, testId }: ImageCropStageProps) {
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [media, setMedia] = useState<MediaSize | null>(null);
  const cropperRef = useRef<Cropper>(null);
  useRemeasureAfterEnter(cropperRef);
  const areaProps: HTMLAttributes<HTMLDivElement> & DataAttrs = { "aria-label": areaLabel, "data-test-id": testId ? `${testId}-area` : undefined };
  const imageProps: ImgHTMLAttributes<HTMLElement> & DataAttrs = { "data-test-id": testId ? `${testId}-image` : undefined, onError: onMediaError };
  return (
    <Cropper
      ref={cropperRef}
      image={src}
      crop={crop}
      zoom={zoom}
      rotation={rotation}
      minZoom={minZoom}
      maxZoom={maxZoom}
      aspect={aspect ?? naturalAspect(media, rotation)}
      cropShape={cropShape}
      showGrid={cropShape === "rect"}
      onCropChange={setCrop}
      onZoomChange={onZoomChange}
      onMediaLoaded={setMedia}
      onCropComplete={(_percent: Area, pixels: Area) => onAreaChange(pixels)}
      disableAutomaticStylesInjection
      cropperProps={areaProps}
      mediaProps={imageProps}
      classes={{ containerClassName: "rounded-md bg-black/80", cropAreaClassName: "focus-visible:outline-2 focus-visible:outline-[rgb(var(--amber))]" }}
      keyboardStep={8}
    />
  );
}

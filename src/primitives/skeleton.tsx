"use client";

import type { CSSProperties } from "react";

import { useSkeletonDelay } from "./skeleton-delay";
import { useDelayedFlag } from "./use-delayed-flag";

export type SkeletonShape = "text" | "rect" | "circle";

/** 圆角档:`control` 控件圆角(缺省)/ `surface` 卡片圆角(与卡片外框一致)/ `full` 胶囊。 */
export type SkeletonRadius = "control" | "surface" | "full";

export interface SkeletonProps {
  /** `text` 多行文字条(默认)/ `rect` 块 / `circle` 圆(头像)。 */
  shape?: SkeletonShape;
  /** 仅 `text`:行数,默认 3;最后一行收短为 60%。 */
  lines?: number;
  /** 宽度(数字 = px)。text 默认 100%,circle 默认 36px(= 头像缺省尺寸)。 */
  width?: number | string;
  /** 高度(数字 = px)。rect 默认 80px,circle 与宽度一致。 */
  height?: number | string;
  /** 圆角档(text 的每一行、rect 块);缺省 `control`。circle 恒为全圆。卡片占位用 `surface`。 */
  radius?: SkeletonRadius;
  /**
   * 延迟多少毫秒才显示,默认 200(可由 `SkeletonDelayProvider` / 测试开关改缺省);快速加载不闪骨架。传 0 立即显示。
   * 延迟期间:显式给了 width / height 的,先画同尺寸的不可见占位(不闪光,布局不跳);未定尺寸的 text 什么都不画。
   */
  delayMs?: number;
  className?: string;
  testId?: string;
}

/** 与 DataRegion / ChartCard 一致的闪光块;动效级别由 CSS(motion-levels)统一处理。 */
const SHIMMER = "block animate-shimmer";
// 完整字面量,保证 Tailwind 扫描得到。
const RADIUS: Record<SkeletonRadius, string> = {
  control: "rounded-[calc(var(--radius-control)+1px)]",
  surface: "rounded-[var(--radius-surface)]",
  full: "rounded-full",
};
/**
 * 文字条跟字号档走(0.34):条高 = 正文字号(14),条距 = 正文行高 − 字号(22 − 14 = 8),
 * 每行占 22px,与终态 `text-body` 文本块逐行对齐;宿主改了 `--text-size-body*`,骨架跟着变。
 * 回退值是缺省档,没引入 theme.css 的宿主也对得上。
 */
export const SKELETON_TEXT_LINE = "h-[var(--text-size-body,14px)]";
export const SKELETON_TEXT_GAP = "gap-[calc(var(--text-size-body-lh,22px)_-_var(--text-size-body,14px))]";
const LAST_LINE_WIDTH = "60%";
/** 圆形缺省直径 = 头像缺省尺寸(UserAvatar / EntityAvatar sm = 36px)。 */
const CIRCLE_DEFAULT = "36px";

function toCss(v: number | string | undefined): string | undefined {
  return typeof v === "number" ? `${v}px` : v;
}

function TextLines({ lines, width, radius, shimmer = true }: { lines: number; width?: string; radius: string; shimmer?: boolean }) {
  const count = Math.max(1, Math.floor(lines));
  return (
    <span data-part="lines" className={`flex flex-col ${SKELETON_TEXT_GAP}`} style={{ width: width ?? "100%" }}>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          data-part="line"
          className={`${shimmer ? SHIMMER : "block"} ${radius} ${SKELETON_TEXT_LINE}`}
          style={{ width: count > 1 && i === count - 1 ? LAST_LINE_WIDTH : "100%" }}
        />
      ))}
    </span>
  );
}

function shapeStyle(shape: "rect" | "circle", width?: string, height?: string): CSSProperties {
  if (shape === "circle") {
    const size = width ?? height ?? CIRCLE_DEFAULT;
    return { width: size, height: height ?? size };
  }
  return { width: width ?? "100%", height: height ?? "80px" };
}

/** 圆角类与公共属性(circle 恒为全圆)。 */
function skeletonAttrs(shape: SkeletonShape, radius: SkeletonRadius, testId: string | undefined) {
  const round = shape === "circle";
  const common = { "aria-hidden": true as const, "data-test-id": testId, "data-shape": shape, "data-radius": round ? "full" : radius };
  return { corner: round ? RADIUS.full : RADIUS[radius], common };
}

interface PlaceholderInput {
  shape: SkeletonShape;
  lines: number;
  w?: string;
  h?: string;
  corner: string;
  className: string;
}

/** 延迟期间的不可见占位:与到期后同结构 / 同尺寸(text 也画同样的行),visibility:hidden,不闪光。 */
function hiddenPlaceholder({ shape, lines, w, h, corner, className }: PlaceholderInput, common: Record<string, unknown>) {
  if (shape === "text") {
    return (
      <span {...common} data-part="skeleton" data-pending="" className={`block ${className}`.trim()} style={{ visibility: "hidden" }}>
        <TextLines lines={lines} width={w} radius={corner} shimmer={false} />
      </span>
    );
  }
  return <span {...common} data-part="skeleton" data-pending="" className={`block ${corner} ${className}`.trim()} style={{ ...shapeStyle(shape, w, h), visibility: "hidden" }} />;
}

/**
 * 加载占位。默认延迟 200ms 才出现(快速返回时不闪烁;定了尺寸的先占住空间),对读屏隐藏 ——
 * 忙碌状态应由外层容器的 `aria-busy` 表达。
 */
export function Skeleton({ shape = "text", lines = 3, width, height, radius = "control", delayMs, className = "", testId }: SkeletonProps) {
  const visible = useDelayedFlag(true, useSkeletonDelay(delayMs));
  const w = toCss(width);
  const h = toCss(height);
  const { corner, common } = skeletonAttrs(shape, radius, testId);
  if (!visible) return w === undefined && h === undefined ? null : hiddenPlaceholder({ shape, lines, w, h, corner, className }, common);
  if (shape === "text") {
    return (
      <span {...common} data-part="skeleton" className={`block ${className}`.trim()}>
        <TextLines lines={lines} width={w} radius={corner} />
      </span>
    );
  }
  return <span {...common} data-part="skeleton" className={`${SHIMMER} ${corner} ${className}`.trim()} style={shapeStyle(shape, w, h)} />;
}

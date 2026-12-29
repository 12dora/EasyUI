"use client";

import type { CSSProperties } from "react";

import { Icon } from "../icons/icon";
import { useMotion, useMotionLevel, type MotionProp } from "../motion-policy";

export type DisclosureChevronGlyph = "chevronRight" | "chevronDown";

export const DISCLOSURE_CHEVRON_TRANSITION =
  "transition-transform duration-[var(--duration-fast)] ease-[var(--ease-out-paper)] motion-reduce:transition-none";

const OVERRIDE_TRANSITION = "transition-transform motion-reduce:transition-none";

export interface DisclosureChevronProps {
  open: boolean;
  glyph?: DisclosureChevronGlyph;
  size?: 14 | 16;
  motion?: MotionProp;
  part?: string;
  className?: string;
}

function resolveChevronTransition(motion: MotionProp | undefined) {
  const spec = useMotion("state", motion);
  const level = useMotionLevel();
  if (!spec || spec.duration <= 0) return { transitionClass: "", style: undefined };
  if (motion === undefined && level === "default") return { transitionClass: DISCLOSURE_CHEVRON_TRANSITION, style: undefined };
  return {
    transitionClass: OVERRIDE_TRANSITION,
    style: { transitionDuration: `${spec.duration}s`, transitionTimingFunction: `cubic-bezier(${spec.ease.join(",")})` } as CSSProperties,
  };
}

/**
 * 内部共用的旋转披露箭头:通过 `useMotion("state", motion)` 解析时长与缓动,
 * 默认档用 `--duration-fast` / `--ease-out-paper` token 类,覆盖 / subtle 同步内联时长与缓动,
 * `none` / 减弱动效 / `duration: 0` 关闭过渡。
 */
export function DisclosureChevron({
  open,
  glyph = "chevronRight",
  size = 14,
  motion,
  part,
  className,
}: DisclosureChevronProps) {
  const { transitionClass, style } = resolveChevronTransition(motion);
  const rotated = glyph === "chevronRight" ? "rotate-90" : "rotate-180";
  const classes = `inline-flex shrink-0 ${transitionClass} ${open ? rotated : ""} ${className ?? ""}`
    .replace(/\s+/g, " ")
    .trim();
  return (
    <span aria-hidden="true" data-part={part} className={classes} style={style}>
      <Icon glyph={glyph} size={size} />
    </span>
  );
}

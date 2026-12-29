"use client";

import { useMotion, type MotionProp } from "../motion-policy";

export type SuccessCheckTone = "positive" | "accent";

export interface SuccessCheckProps {
  size?: number;
  /** 读屏文本(如「已提交」);不给时整个图形 aria-hidden。 */
  label?: string;
  tone?: SuccessCheckTone;
  className?: string;
  testId?: string;
  /** 画圈 / 画勾动效:缺省跟随最近的 `<MotionPolicy>`;`"none"` 直接给终态。 */
  motion?: MotionProp;
}

const TONE_COLOR: Record<SuccessCheckTone, string> = {
  positive: "rgb(var(--evergreen))",
  accent: "rgb(var(--action))",
};

/** 表单提交成功反馈:圆圈先画(360ms)再画勾(240ms);减少动态 / MotionPolicy none / motion="none" 直接给终态。 */
export function SuccessCheck({ size = 56, label, tone = "positive", className = "", testId, motion }: SuccessCheckProps) {
  const reduced = useMotion("feedback", motion) === null;
  const color = TONE_COLOR[tone];
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  return (
    <span
      className={`inline-flex ${reduced ? "" : "easy-success-check"} ${className}`.trim()}
      data-tone={tone}
      data-reduced-motion={reduced ? "true" : undefined}
      data-test-id={testId}
      {...a11y}
    >
      <svg width={size} height={size} viewBox="0 0 56 56" fill="none" aria-hidden="true" focusable="false">
        <circle cx="28" cy="28" r="26" fill={color} fillOpacity={0.1} />
        <circle
          className={reduced ? undefined : "easy-success-check-circle"}
          cx="28"
          cy="28"
          r="26"
          stroke={color}
          strokeWidth={2}
          pathLength={1}
          transform="rotate(-90 28 28)"
        />
        <path
          className={reduced ? undefined : "easy-success-check-mark"}
          d="M17 29l7 7 15-16"
          stroke={color}
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={1}
        />
      </svg>
    </span>
  );
}

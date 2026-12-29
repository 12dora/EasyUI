"use client";

import type { CSSProperties } from "react";

import { motionStyle, type MotionSpec } from "../motion-policy";

/**
 * `ProgressBar` 的「进行中」装饰:不确定态的游动条、已填部分上的柔光。
 * 只动 transform(合成层),级别 none / 系统减少动态时由调用方不渲染动画类(游动条退为静态三分之一段)。
 */

/** 流式补间的时长(秒):略短于 1 s 的轮询间隔,条在两次数据之间持续前进而不停顿。 */
export const PROGRESS_STREAM_TWEEN_S = 0.9;

/** 游动条宽度占轨道的比例(百分比)。 */
const RUNNER_WIDTH_PERCENT = 35;

/** 无动效时静止的游动条用低透明度:一段实心的 35% 会被读成真实进度。 */
const STATIC_RUNNER_OPACITY = 0.35;

/** 流式补间的过渡:线性,不做缓出(缓出会在每次数据到达前停下)。 */
export function streamTransition(on: boolean): string | undefined {
  return on ? `transform ${PROGRESS_STREAM_TWEEN_S}s linear` : undefined;
}

/** 非流式的过渡:读 `motionStyle` 写下的补间变量;`delayMs` 为首次生长的错峰。 */
export function flowTransition(spec: MotionSpec | null, delayMs = 0): string | undefined {
  return spec ? `transform var(--easy-motion-duration) var(--easy-motion-ease) ${delayMs}ms` : undefined;
}

function scaleOf(percent: number, grown: boolean): string {
  return `scaleX(${grown ? Math.round(Math.min(100, Math.max(0, percent)) * 100) / 10000 : 0})`;
}

interface SheenProps {
  /** 已填部分占轨道的百分比(0–100)。 */
  percent: number;
  /** 首次生长之后为 true;之前保持 scaleX(0),这样生长与已填部分同步。 */
  grown: boolean;
  transition: string | undefined;
  /** 过渡变量所属的规格(流式补间为 null)。 */
  spec: MotionSpec | null;
}

/**
 * 已填部分上的柔光:一层与已填部分同宽(同一套 scaleX 补间)的裁剪框,里面一道淡色光带周期性扫过。
 * 光带取白色低透明度(深色主题下纸色是深色,会变成阴影),叠在任意色调的填充上都不抢眼;仅在运行中(调用方判断)显示。
 */
export function ActiveSheen({ percent, grown, transition, spec }: SheenProps) {
  const style: CSSProperties = { transform: scaleOf(percent, grown), transition, ...motionStyle(spec) };
  return (
    <span aria-hidden="true" data-part="sheen" className="pointer-events-none absolute inset-y-0 left-0 w-full origin-left overflow-hidden" style={style}>
      <span className="easy-progress-sheen absolute inset-y-0 left-0 w-1/2" />
    </span>
  );
}

interface RunnerProps {
  /** 色调 token 的 `rgb(var(--…))` 颜色。 */
  color: string;
  /** false = 静态(无动效):三分之一段停在起点。 */
  animated: boolean;
}

/**
 * 不确定态的游动条:一段窄条在轨道上从左游到右循环(transform: translateX)。
 * 与已填部分同色,游过已填部分时看不见,所以「已填 + 剩余不确定」自然只在剩余部分游动。
 */
export function IndeterminateRunner({ color, animated }: RunnerProps) {
  return (
    <span
      aria-hidden="true"
      data-part="indeterminate"
      className={`absolute inset-y-0 left-0 rounded-full ${animated ? "easy-progress-runner" : ""}`.trim()}
      style={{ width: `${RUNNER_WIDTH_PERCENT}%`, backgroundColor: color, opacity: animated ? undefined : STATIC_RUNNER_OPACITY }}
    />
  );
}

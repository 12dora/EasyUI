"use client";

import { useState, type AnimationEvent, type CSSProperties, type ReactNode } from "react";

import { motionStyle, useEntryOnce, useMotion, useMotionLevel, type MotionProp } from "../motion-policy";

export type RevealTag = "div" | "section" | "li" | "article" | "span" | "header" | "aside";

export interface RevealProps {
  children: ReactNode;
  as?: RevealTag;
  /** 额外延迟(ms);与 index 同时给时两者相加。 */
  delay?: number;
  /** 错峰序号 → staggerDelay(index)。 */
  index?: number;
  /** 进场动效覆盖:"none" / "subtle" / 已注册预设名 / 局部参数;缺省跟随 MotionPolicy。 */
  motion?: MotionProp;
  className?: string;
  testId?: string;
}

/** 列表错峰延迟:index × stepMs,序号封顶 max(超过的项与第 max 项同时出现)。 */
export function staggerDelay(index: number, stepMs = 40, max = 8): number {
  const safe = Math.max(0, Math.min(Math.floor(index), max));
  return safe * stepMs;
}

/** 没有进场(或已结束)时的内联样式:共用同一个空对象。 */
const NO_STYLE: CSSProperties = {};

/**
 * 纯 CSS 进场:SSR 安全、不依赖 motion/react。
 * 默认级别且未传 motion 时沿用 .easy-fade-up(时长/位移与历史一致);
 * 其它级别或局部覆盖走 .easy-motion-enter + motionStyle 变量。
 * 策略为 none 或减弱动效时不挂动画类,直接呈现最终状态。
 * 处在 `MotionEntryScope entry={false}` 之下(同一分区内切页签、换视图等「不是新内容」的重挂)时同样不挂动画类。
 * 选用哪套类在挂载时锁定:父级重渲染不会换类、不会重放进场。
 */
interface RevealMotion {
  motionClass: string;
  style: CSSProperties;
}

const IDLE_MOTION: RevealMotion = { motionClass: "", style: NO_STYLE };

/** 解析进场类与内联变量;选用哪套类在挂载时锁定,父级重渲染不会换类。 */
function useRevealMotion(motion: MotionProp | undefined, delay: number, index: number | undefined): RevealMotion {
  const spec = useMotion("enter", motion);
  const level = useMotionLevel();
  const entryOnce = useEntryOnce();
  // 是否入场在挂载时锁定:useEntryOnce 首次提交后翻为 false,不能让它在重渲染时把进行中的动画摘掉。
  const [entry] = useState(entryOnce);
  const [legacy] = useState(() => motion === undefined && level === "default");
  if (!spec || !entry) return IDLE_MOTION;
  const step = legacy ? 40 : spec.stagger;
  const max = legacy ? 8 : spec.staggerMax;
  const total = Math.max(0, delay) + (index === undefined ? 0 : staggerDelay(index, step, max));
  if (legacy) return { motionClass: "easy-fade-up", style: { "--easy-delay": `${total}ms` } as CSSProperties };
  return {
    motionClass: "easy-motion-enter",
    style: { ...motionStyle(spec), "--easy-motion-delay": `${total}ms` } as CSSProperties,
  };
}

export function Reveal({ children, as: Tag = "div", delay = 0, index, motion, className = "", testId }: RevealProps) {
  const resolved = useRevealMotion(motion, delay, index);
  // 进场结束后摘掉动画类:常驻挂载的元素从 display:none 再显示时不会重放进场。
  const [done, setDone] = useState(false);
  const { motionClass, style } = done ? IDLE_MOTION : resolved;
  const onAnimationEnd = (event: AnimationEvent<HTMLElement>) => {
    if (event.target === event.currentTarget) setDone(true);
  };
  return (
    <Tag
      className={`${motionClass} ${className}`.trim()}
      style={style}
      data-test-id={testId}
      onAnimationEnd={motionClass ? onAnimationEnd : undefined}
    >
      {children}
    </Tag>
  );
}

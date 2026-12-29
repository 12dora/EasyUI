"use client";

/**
 * motion 运行时(外壳的 JS 动效部件),只经 `motion-runtime-loader` 的 `import("./motion-runtime")` 异步加载。
 * 不要静态 import 本文件:它带完整的 motion 特性包(动画 / 退出 / 手势 / layout / drag,约 124 KiB),
 * 静态引用会让这些代码回到宿主首包。同步侧先渲染没有动画的静态等价节点,本模块到位后换成这里的动效版本。
 *
 * 不在 `MotionPolicy` 里放 `MotionConfig` / `LazyMotion`:它们与 `m` 同属 `motion/react` 桶文件,
 * 同步代码一引用桶文件,打包器就把特性包拆不出去(共享块)。这里每个部件自己按 `MotionPolicy` 档位包一层 `MotionConfig`。
 */
import { AnimatePresence, MotionConfig, motion, type Transition } from "motion/react";
import "./motion-abort";
import type { ReactNode } from "react";

import { useMotionLevel } from "./motion-policy";

/** 数字补间(`AnimatedNumber` 用):与 `motion/react` 的 `animate` 同一个函数,只是经异步运行时取。 */
export { animate } from "motion/react";

/** 与 `MotionPolicy` 一致:级别 none 一律关闭 transform 动效,否则跟随系统「减少动态」。 */
function PolicyMotionConfig({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion={useMotionLevel() === "none" ? "always" : "user"}>{children}</MotionConfig>;
}

export function MotionMarker({ layoutId, className, transition }: { layoutId: string; className: string; transition: Transition }) {
  return (
    <PolicyMotionConfig>
      <motion.span layoutId={layoutId} className={className} transition={transition} aria-hidden />
    </PolicyMotionConfig>
  );
}

export interface MotionPanelProps {
  /** 面板身份:变化时旧面板先退出(`mode="wait"`),再进新面板。 */
  panelKey: string;
  /** `initial` / `animate` / `exit` / `transition`(见 `panelMotion`)。 */
  motionProps: Record<string, unknown>;
  className: string;
  testId?: string;
  children: ReactNode;
}

export function MotionPanel({ panelKey, motionProps, className, testId, children }: MotionPanelProps) {
  return (
    <PolicyMotionConfig>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={panelKey} {...motionProps} className={className} data-test-id={testId}>
          {children}
        </motion.div>
      </AnimatePresence>
    </PolicyMotionConfig>
  );
}

"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { useMotion, useMotionDomLevel, type MotionProp, type MotionSpec } from "../motion-policy";

/**
 * 客户端导航进行中的进度条:内容列顶边一条 2px 琥珀色细轨。
 *
 * 只在导航"慢到能被感知"时才出现(延迟 `NAV_PROGRESS_DELAY_MS`),所以本地/已预取的
 * 秒开导航永远不会闪一下;内容本身保持上一页不动(不要为此重新引入 route 级 loading.tsx
 * 或 <Suspense> —— 遵循后端平台框架 EasyFrame 的壳层感知加载契约与 React ~300ms 的
 * Suspense 揭示节流)。
 *
 * 动效全走 CSS 关键帧(theme.css 里的 `easyNavProgress*`),shell 关键路径上不引
 * motion/react。跟随最近的 `<MotionPolicy>` 与 `motion` 属性:无动效时
 * (`"none"` / 系统减少动态)关键帧被关掉,只剩纯显示 / 隐藏,收尾不再补满淡出。
 */

/** 进入延迟:pending 持续这么久之后进度条才显形。 */
export const NAV_PROGRESS_DELAY_MS = 150;

type Phase = "idle" | "running" | "done";

export interface NavigationProgressProps {
  /** 有一次客户端导航在途。 */
  pending: boolean;
  /** 本地化的状态文案(视觉隐藏,只读给读屏)。 */
  label?: string;
  /** 根节点 `data-test-id`;细轨为 `${testId}-bar`。 */
  testId?: string;
  /** 动效:缺省跟随最近的 `<MotionPolicy>`;`"none"` 关闭(直接显示 / 隐藏)。 */
  motion?: MotionProp;
}

/** 进度条阶段机:pending 延迟显形 → running;落下时已显形且有动效则补满淡出(done,exitMs 后回 idle)。 */
function useProgressPhase(pending: boolean, animated: boolean, exitMs: number): Phase {
  const [phase, setPhase] = useState<Phase>("idle");
  const [lastPending, setLastPending] = useState(pending);

  // 渲染期间调整 state:
  //   pending 抬起 —— 一律回到 idle,150ms 的延迟窗口必须从"没显形"重新算起,
  //     否则上一次导航还在收尾(done)时紧接着的第二次导航会顶着一条正在淡出的死线;
  //   pending 落下 —— 已显形的补满淡出(done),没显形过的、或无动效时直接回 idle。
  if (lastPending !== pending) {
    setLastPending(pending);
    setPhase((current) => {
      if (pending) return "idle";
      return current === "running" && animated ? "done" : "idle";
    });
  }

  useEffect(() => {
    if (!pending) return undefined;
    const timer = setTimeout(() => setPhase("running"), NAV_PROGRESS_DELAY_MS);
    return () => clearTimeout(timer);
  }, [pending]);

  useEffect(() => {
    if (pending || phase !== "done") return undefined;
    const timer = setTimeout(() => setPhase("idle"), exitMs);
    return () => clearTimeout(timer);
  }, [pending, phase, exitMs]);

  return phase;
}

/** 2px 的可视细轨:纯视觉,overflow-hidden 只裁它自己 —— 状态文案放在它外面,免得读屏文本被这 2px 的裁剪盒子夹住。 */
function ProgressTrack({ phase, spec, testId }: { phase: Phase; spec: MotionSpec | null; testId?: string }) {
  const done = phase === "done";
  const doneStyle = done && spec ? ({ "--easy-motion-duration": `${spec.duration}s` } as CSSProperties) : undefined;
  return (
    <div className="h-0.5 overflow-hidden">
      {phase !== "idle" ? (
        <span
          data-test-id={testId ? `${testId}-bar` : undefined}
          className={`block h-full w-full ${done ? "easy-nav-progress-done" : "easy-nav-progress-grow"}`}
          style={doneStyle}
        />
      ) : null}
    </div>
  );
}

export function NavigationProgress({ pending, label, testId, motion }: NavigationProgressProps) {
  // 收尾(补满 + 淡出)时长取 navigation 规格,与 `.easy-nav-progress-done` 同一份规格(CSS 动画时长经 `--easy-motion-duration` 写在细轨上)。
  const spec = useMotion("navigation", motion);
  const exitMs = spec ? Math.round(spec.duration * 1000) : 0;
  const domLevel = useMotionDomLevel(motion);
  const phase = useProgressPhase(pending, spec !== null, exitMs);
  const visible = phase !== "idle";

  return (
    <div
      data-test-id={testId}
      data-state={phase}
      data-easy-motion={motion === undefined ? undefined : domLevel}
      role={visible ? "status" : undefined}
      aria-hidden={visible ? undefined : true}
      className="pointer-events-none absolute inset-x-0 top-0 z-20"
    >
      <ProgressTrack phase={phase} spec={spec} testId={testId} />
      {visible && label ? <span className="easy-visually-hidden">{label}</span> : null}
    </div>
  );
}

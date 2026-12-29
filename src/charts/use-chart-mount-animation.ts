"use client";

import { useEffect, useState } from "react";

import { CHART_ANIMATION } from "../chart-theme";
import { useEntryOnce, useMotion, type MotionProp } from "../motion-policy";

/** 动画时长之外多留的余量(ms),避免在最后一帧把动画掐掉。 */
const SETTLE_MARGIN_MS = 50;

/**
 * 图表只在第一次画出数据时生长一次:返回值直接交给 recharts 一类图表库的 `isAnimationActive`
 * (本库自绘的图表不需要它)。
 *
 * `ready`(数据到了)变 true 之后等一个入场动画时长就关掉,之后刷新数据不再重播;
 * 系统「减少动态效果」、`<MotionPolicy level="none">`、图表自己的 `motion="none"`(第二个参数)
 * 或挂载在 `MotionEntryScope entry={false}` 之下(同分区切页签重挂,不是新内容)时恒为 false。
 * 每个调用实例各自记一次,不跨实例共享。
 */
export function useChartMountAnimation(ready: boolean, motionProp?: MotionProp): boolean {
  const motion = useMotion("enter", motionProp);
  const entryOnce = useEntryOnce();
  // 挂载时锁定:useEntryOnce 首次提交后即翻为 false,不能据此提前掐掉进行中的生长。
  const [done, setDone] = useState(() => !entryOnce);
  useEffect(() => {
    if (!ready || done) return undefined;
    const timer = window.setTimeout(() => setDone(true), CHART_ANIMATION.durationMs + SETTLE_MARGIN_MS);
    return () => window.clearTimeout(timer);
  }, [ready, done]);
  return motion !== null && !done;
}

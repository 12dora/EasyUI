"use client";

import { useLayoutEffect, type CSSProperties } from "react";

import { useMotion, type MotionProp, type MotionSpec } from "../motion-policy";
import { useTabIndicator, type TabIndicatorAxis, type TabIndicatorMetrics } from "./tab-indicator";

/**
 * TabList 唯一的指示条(所有变体、两个方向同一套测量与动效):
 * - `line`(underline / plain):只动 transform —— 1px 的条按 translate(offset) + scale(size) 定位与伸缩,不触发布局。
 *   横向底边 2px(`translateX` + `scaleX`),竖向起始边 3px(`translateY` + `scaleY`)。
 * - `pill`:当前页签的底色块 = 指示条本身(圆角 + `bg-action-soft`)。圆角不能被 scale 拉伸,
 *   所以按 translate 定位、宽高内联;它是绝对定位的独立块,改宽高不牵动其它元素的布局。
 * 时长取主题令牌(MotionPolicy subtle 由 CSS 缩放);级别 none / 系统减少动态不挂过渡。
 * SegmentedToggle 的选中滑块也是这里的 `pill`(换 `skin` 与触发器选择器),不另写一套测量。
 */
export type TabIndicatorKind = "line" | "pill";

const LINE_CLASS: Record<TabIndicatorAxis, string> = {
  x: "pointer-events-none absolute bottom-0 left-0 h-0.5 w-px origin-left bg-action",
  y: "pointer-events-none absolute start-0 top-0 h-px w-0.75 origin-top bg-action",
};
const PILL_CLASS = "pointer-events-none absolute left-0 top-0";
/** TabList pill 的底色块外观;`skin` 可替换(定位类不变)。 */
const PILL_SKIN = "rounded-[var(--radius-control)] bg-action-soft";
const MOTION_CLASS: Record<TabIndicatorKind, string> = {
  line: "transition-transform duration-[var(--duration-base)] ease-[var(--ease-out-paper)]",
  pill: "transition-[transform,width,height] duration-[var(--duration-base)] ease-[var(--ease-out-paper)]",
};

function lineTransform(metrics: TabIndicatorMetrics | null, axis: TabIndicatorAxis): string {
  const offset = metrics?.offset ?? 0;
  const size = metrics?.size ?? 0;
  return axis === "x" ? `translateX(${offset}px) scaleX(${size})` : `translateY(${offset}px) scaleY(${size})`;
}

/** 底色块:横向 offset 是 x、cross 是 y;竖向反过来。 */
function pillBox(metrics: TabIndicatorMetrics | null): CSSProperties {
  if (metrics === null) return { transform: "translate(0px, 0px)", width: 0, height: 0 };
  const horizontal = metrics.axis === "x";
  const [x, y] = horizontal ? [metrics.offset, metrics.crossOffset] : [metrics.crossOffset, metrics.offset];
  const [width, height] = horizontal ? [metrics.size, metrics.crossSize] : [metrics.crossSize, metrics.size];
  return { transform: `translate(${x}px, ${y}px)`, width, height };
}

interface StyleArgs {
  readonly kind: TabIndicatorKind;
  readonly axis: TabIndicatorAxis;
  readonly metrics: TabIndicatorMetrics | null;
  readonly spec: MotionSpec | null;
  readonly motion: MotionProp | undefined;
  readonly shownOpacity: number;
}

/** 位置与伸缩;motion 对象给了时长时内联覆盖令牌时长(级别名走 CSS 令牌,subtle 由 motion-levels.css 缩放)。 */
function indicatorStyle({ kind, axis, metrics, spec, motion, shownOpacity }: StyleArgs): CSSProperties {
  const custom = typeof motion === "object" && spec !== null ? { transitionDuration: `${spec.duration}s` } : undefined;
  const box = kind === "pill" ? pillBox(metrics) : { transform: lineTransform(metrics, axis) };
  return { ...custom, ...box, opacity: metrics === null ? 0 : shownOpacity };
}

export interface TabIndicatorProps {
  readonly strip: HTMLElement | null;
  /** 条上页签的 key(按渲染顺序;收进菜单的不算)。 */
  readonly keys: readonly string[];
  readonly activeKey: string;
  /** 为真时保留上一次的位置不重测(选中页签暂时不在条上、马上回来)。 */
  readonly hold?: boolean;
  readonly axis: TabIndicatorAxis;
  readonly kind: TabIndicatorKind;
  readonly testId?: string;
  readonly motion?: MotionProp;
  /** 触发器选择器,缺省 `[role="tab"]`。 */
  readonly selector?: string;
  /** 文字之外会改变触发器几何的数据(见 `useTabIndicator`)。 */
  readonly signature?: string;
  /** 只对 `pill`:替换底色块外观类(圆角、底色、投影)。 */
  readonly skin?: string;
  /** 有位置时的不透明度,缺省 1(选中项禁用时随选项一起变淡)。 */
  readonly shownOpacity?: number;
  /** 指示条有 / 没有位置时调用(layout 阶段,绘制前):宿主据此在指示条就位前自己画选中外观。 */
  readonly onPlacedChange?: (placed: boolean) => void;
}

export function TabIndicator({ strip, keys, activeKey, hold = false, axis, kind, testId, motion, selector, signature, skin, shownOpacity = 1, onPlacedChange }: TabIndicatorProps) {
  const spec = useMotion("navigation", motion);
  const { metrics, animate } = useTabIndicator(strip, { keys, activeKey, axis, hold, selector, signature });
  const placed = metrics !== null;
  useLayoutEffect(() => {
    onPlacedChange?.(placed);
  }, [placed, onPlacedChange]);
  const base = kind === "pill" ? `${PILL_CLASS} ${skin ?? PILL_SKIN}` : LINE_CLASS[axis];
  return (
    <span
      aria-hidden="true"
      className={animate && spec !== null ? `${base} ${MOTION_CLASS[kind]}` : base}
      style={indicatorStyle({ kind, axis, metrics, spec, motion, shownOpacity })}
      data-tab-indicator={kind}
      data-axis={axis}
      data-test-id={testId ? `${testId}-indicator` : undefined}
    />
  );
}

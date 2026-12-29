"use client";

import type { CSSProperties, ReactNode } from "react";
import { CHART_TOKENS } from "../chart-theme";
import { motionStyle, useMotion, type MotionProp } from "../motion-policy";

/** 构成条 / 计数条共用的分段:`value` 决定宽度,`color` 缺省按位置取 `CHART_TOKENS.series`。 */
export interface BarSegment {
  key: string;
  value: number;
  /** 宿主 CSS 颜色串,如 `CHART_TOKENS.semantic.success`;缺省按数组位置取序列色。 */
  color?: string;
  /** 图例 / 读屏 / 悬停提示用的分段名;缺省用 `key`。 */
  label?: string;
}

/** 两条共用的尺寸档:xs 6px / sm 8px / md 12px。 */
export type BarSize = "xs" | "sm" | "md";

/** 图例:true 默认图例,false 不显示,节点替换,函数拿到**原始**分段(含 0 值,颜色已补全)。 */
export type BarLegend<S extends BarSegment> = boolean | ReactNode | ((segments: readonly ResolvedSegment<S>[]) => ReactNode);

export type ResolvedSegment<S extends BarSegment> = S & { color: string; label: string };

export const BAR_TRACK_HEIGHT: Record<BarSize, string> = { xs: "h-1.5", sm: "h-2", md: "h-3" };

/** 中性轨道底色;全 0 / 空数据时轨道只显示这一层。 */
export const BAR_TRACK_CLASS = "flex w-full overflow-hidden rounded-full bg-ink/[0.06]";

export function magnitude(value: number): number {
  return Number.isFinite(value) ? Math.abs(value) : 0;
}

/** 补全默认颜色与名称;颜色按原数组位置循环取 `CHART_TOKENS.series`。 */
export function resolveSegments<S extends BarSegment>(segments: readonly S[]): ResolvedSegment<S>[] {
  const series = CHART_TOKENS.series;
  return segments.map((s, i) => ({ ...s, color: s.color ?? series[i % series.length] ?? "", label: s.label ?? s.key }));
}

/**
 * 分段尺寸过渡:首帧(含 SSR)直接画最终比例,只有之后的数据刷新走 `property` 过渡(`useMotion("state")`);
 * `motion="none"` / MotionPolicy none / 系统减少动态时直接到位。
 */
export function useBarTransition(motion: MotionProp | undefined, property: string): CSSProperties {
  const spec = useMotion("state", motion);
  if (!spec) return {};
  return { transition: `${property} var(--easy-motion-duration) var(--easy-motion-ease)`, ...motionStyle(spec) };
}

export function legendNode<S extends BarSegment>(
  legend: BarLegend<S> | undefined,
  all: readonly ResolvedSegment<S>[],
  renderDefault: () => ReactNode,
): ReactNode {
  if (legend === false || legend === null || legend === undefined) return null;
  if (legend === true) return renderDefault();
  return typeof legend === "function" ? legend(all) : legend;
}

/** 默认图例:色块 + 名称 + 格式化值。 */
export function BarLegendList<S extends BarSegment>({
  segments,
  format,
  testId,
}: {
  segments: readonly ResolvedSegment<S>[];
  format: (value: number) => string;
  testId?: string;
}) {
  return (
    <ul data-part="legend-list" data-test-id={testId} className="flex flex-wrap gap-x-3 gap-y-1 text-caption text-ink-soft">
      {segments.map((s) => (
        <li key={s.key} data-key={s.key} className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-2 rounded-xs" style={{ backgroundColor: s.color }} />
          <span>{s.label}</span>
          <span data-part="legend-value" className="tabular-nums text-ink">
            {format(s.value)}
          </span>
        </li>
      ))}
    </ul>
  );
}

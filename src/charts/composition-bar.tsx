"use client";

import type { ReactNode } from "react";
import { formatNumber } from "../format";
import { resolveUiLocale, type UiLocale } from "../label-locale";
import type { MotionProp } from "../motion-policy";
import { useDefaultLabels } from "../use-default-labels";
import { useUiLocale } from "../ui-locale";
import { COMPOSITION_BAR_LABEL_CATALOG } from "./composition-bar-labels";
import {
  BAR_TRACK_CLASS,
  BAR_TRACK_HEIGHT,
  BarLegendList,
  legendNode,
  magnitude,
  resolveSegments,
  useBarTransition,
  type BarLegend,
  type BarSegment,
  type BarSize,
  type ResolvedSegment,
} from "./composition-bar-track";

/** 宽度 ∝ |value| / Σ|value|。 */
export type CompositionSegment = BarSegment;

export interface CompositionBarLabels {
  /** 全部为 0 时轨道的读屏名。 */
  empty: string;
}

export interface CompositionBarProps {
  segments: readonly CompositionSegment[];
  /** 默认不显示;true 默认图例,节点替换,函数拿到**原始**分段(含 0 值)。 */
  legend?: BarLegend<CompositionSegment>;
  /** 轨道高度:xs 6px / sm 8px / md 12px(默认)。 */
  size?: BarSize;
  /** 刷新时的尺寸过渡(首帧直接画最终比例);"none" 关闭。 */
  motion?: MotionProp;
  "aria-label"?: string;
  labels?: Partial<CompositionBarLabels>;
  locale?: UiLocale;
  testId?: string;
  className?: string;
}

function defaultAriaLabel(segments: readonly ResolvedSegment<CompositionSegment>[], total: number): string {
  return segments
    .filter((s) => magnitude(s.value) > 0)
    .map((s) => `${s.label} ${Math.round((magnitude(s.value) / total) * 100)}%`)
    .join(", ");
}

/**
 * 构成条:各段按绝对值占比铺满轨道。0 值段不进轨道,但图例拿到全部分段;
 * 全部为 0 时只显示中性轨道。首帧(含 SSR)即最终宽度,数据刷新只走宽度过渡。
 */
export function CompositionBar(props: CompositionBarProps) {
  const labels = useDefaultLabels(COMPOSITION_BAR_LABEL_CATALOG, props.labels, props.locale);
  const locale = resolveUiLocale(props.locale, useUiLocale());
  const transition = useBarTransition(props.motion, "width");
  const all = resolveSegments(props.segments);
  const total = all.reduce((sum, s) => sum + magnitude(s.value), 0);
  const visible = total > 0 ? all.filter((s) => magnitude(s.value) > 0) : [];
  const legend: ReactNode = legendNode(props.legend, all, () => (
    <BarLegendList segments={all} format={(v) => formatNumber(v, { locale })} />
  ));
  const part = (name: string) => (props.testId ? `${props.testId}-${name}` : undefined);
  return (
    <div
      data-test-id={props.testId}
      data-part="composition-bar"
      data-empty={total > 0 ? undefined : "true"}
      className={`flex flex-col gap-1.5 ${props.className ?? ""}`.trim()}
    >
      <div
        data-part="track"
        data-test-id={part("track")}
        role="img"
        aria-label={props["aria-label"] ?? (total > 0 ? defaultAriaLabel(all, total) : labels.empty)}
        className={`${BAR_TRACK_CLASS} ${BAR_TRACK_HEIGHT[props.size ?? "md"]}`}
      >
        {visible.map((s) => (
          <span
            key={s.key}
            data-part="segment"
            data-key={s.key}
            title={s.label}
            className="block h-full"
            style={{ width: `${(magnitude(s.value) / total) * 100}%`, backgroundColor: s.color, ...transition }}
          />
        ))}
      </div>
      {legend !== null && (
        <div data-part="legend" data-test-id={part("legend")}>
          {legend}
        </div>
      )}
    </div>
  );
}

"use client";

import type { ReactNode } from "react";
import { formatNumber } from "../format";
import { resolveUiLocale, type UiLocale } from "../label-locale";
import type { MotionProp } from "../motion-policy";
import { useDefaultLabels } from "../use-default-labels";
import { useUiLocale } from "../ui-locale";
import { COUNT_SEGMENT_BAR_LABEL_CATALOG } from "./count-segment-bar-labels";
import {
  BAR_TRACK_CLASS,
  BAR_TRACK_HEIGHT,
  BarLegendList,
  legendNode,
  resolveSegments,
  useBarTransition,
  type BarLegend,
  type BarSegment,
  type BarSize,
} from "./composition-bar-track";

/** 互斥计数;`value` 为计数,≤ 0 的段不渲染。 */
export type CountSegment = BarSegment;

export interface CountSegmentBarLabels {
  /** 全部计数 ≤ 0 时图例位置的文案与轨道读屏名。 */
  empty: string;
}

export interface CountSegmentBarProps {
  /** 互斥计数;渲染顺序 = 数组顺序。 */
  segments: readonly CountSegment[];
  /** 默认 true:色块 + 名称 + 计数(只列可见段);节点替换,函数拿到原始分段,false 不显示。 */
  legend?: BarLegend<CountSegment>;
  /** 默认 true:段间 2px 间隙。 */
  gap?: boolean;
  /** 轨道高度:xs 6px / sm 8px(默认)/ md 12px。 */
  size?: BarSize;
  /** 刷新时的尺寸过渡(首帧直接画最终比例);"none" 关闭。 */
  motion?: MotionProp;
  "aria-label"?: string;
  labels?: Partial<CountSegmentBarLabels>;
  locale?: UiLocale;
  testId?: string;
  className?: string;
}

/** 全 0 时只把**默认图例**换成空文案;宿主的节点 / 函数照常渲染(函数拿到含 0 值的原始分段),false 不显示。 */
function countLegend(legend: CountSegmentBarProps["legend"], empty: boolean, emptyText: string, render: () => ReactNode): ReactNode {
  const isDefault = legend === true || legend === undefined;
  if (!empty || !isDefault) return render();
  return (
    <span data-part="empty" className="text-caption text-ink-faint">
      {emptyText}
    </span>
  );
}

/**
 * 互斥计数条:各段按计数 `flex-grow` 分配宽度,计数 ≤ 0 的段不渲染(轨道与默认图例都省略);
 * 全部为 0 时只显示中性轨道,默认图例换成 `labels.empty`(自定义图例照常渲染)。段上用原生 `title` 提示,不依赖 antd。
 */
export function CountSegmentBar(props: CountSegmentBarProps) {
  const labels = useDefaultLabels(COUNT_SEGMENT_BAR_LABEL_CATALOG, props.labels, props.locale);
  const locale = resolveUiLocale(props.locale, useUiLocale());
  const transition = useBarTransition(props.motion, "flex-grow");
  const all = resolveSegments(props.segments);
  const visible = all.filter((s) => Number.isFinite(s.value) && s.value > 0);
  const format = (v: number) => formatNumber(v, { locale });
  const empty = visible.length === 0;
  const part = (name: string) => (props.testId ? `${props.testId}-${name}` : undefined);
  const legend = countLegend(props.legend, empty, labels.empty, () => legendNode(props.legend ?? true, all, () => <BarLegendList segments={visible} format={format} />));
  const aria = props["aria-label"] ?? (empty ? labels.empty : visible.map((s) => `${s.label} ${format(s.value)}`).join(", "));
  const gap = props.gap === false || empty ? "" : "gap-0.5";
  return (
    <div data-test-id={props.testId} data-part="count-segment-bar" data-empty={empty ? "true" : undefined} className={`flex flex-col gap-1.5 ${props.className ?? ""}`.trim()}>
      <div data-part="track" data-test-id={part("track")} role="img" aria-label={aria} className={`${BAR_TRACK_CLASS} ${BAR_TRACK_HEIGHT[props.size ?? "sm"]} ${gap}`.trim()}>
        {visible.map((s) => (
          <span
            key={s.key}
            data-part="segment"
            data-key={s.key}
            title={`${s.label} · ${format(s.value)}`}
            className="block h-full min-w-2"
            style={{ flexGrow: s.value, flexBasis: 0, backgroundColor: s.color, ...transition }}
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

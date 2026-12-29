"use client";

import { memo } from "react";

import { INCOMPLETE_DASH } from "./chart-shell";
import { linePath, lineSegments, type Point2D } from "./geometry";
import { areaPath, splitIncomplete } from "./series-geometry";

/** 面积填充的不透明度:完成期 / 未完成期。 */
const AREA_OPACITY = { complete: 0.16, incomplete: 0.08 } as const;

export interface LineMarksProps {
  /** 多序列折线的序列名(`data-series`);单序列 / 组合图不写。 */
  series?: string;
  /** 每个数据点的像素位置;缺失值为 null。 */
  points: readonly (Point2D | null)[];
  connectNulls: boolean;
  /** 线条档色:折线描边。 */
  color: string;
  /** 面积填充色(面积档);缺省 = `color`。 */
  areaColor?: string;
  /** 面积:折线下方到 `baseline`(0 线的 y)填浅色。 */
  area: boolean;
  baseline: number;
  /** 第一个未完成期下标(-1 = 无):从它前一个有值点起画虚线。 */
  incomplete: number;
  /** 折线宽度(组合图的副序列也用 2)。 */
  strokeWidth?: number;
}

/**
 * 折线 / 面积本身:只依赖布局,换高亮不重画。完成期实线(`chart-line-path`),
 * 未完成期虚线(`chart-line-incomplete`)与实线首尾相接;面积 `chart-area` 在线下方。
 */
export const LineMarks = memo(function LineMarks({ series, points, connectNulls, color, areaColor, area, baseline, incomplete, strokeWidth = 2 }: LineMarksProps) {
  const split = splitIncomplete(points, incomplete);
  const complete = lineSegments(split.complete, connectNulls);
  const pending = lineSegments(split.incomplete, connectNulls);
  const fill = areaColor ?? color;
  const stroke = { fill: "none", stroke: color, strokeWidth, strokeLinejoin: "round", strokeLinecap: "round", pointerEvents: "none" } as const;
  return (
    <g data-part="chart-line" data-series={series}>
      {area ? (
        <g data-part="chart-area" pointerEvents="none">
          <path d={areaPath(complete, baseline)} fill={fill} fillOpacity={AREA_OPACITY.complete} stroke="none" />
          {pending.length > 0 ? <path d={areaPath(pending, baseline)} fill={fill} fillOpacity={AREA_OPACITY.incomplete} stroke="none" /> : null}
        </g>
      ) : null}
      <path data-part="chart-line-path" d={linePath(complete)} {...stroke} />
      {pending.length > 0 ? <path data-part="chart-line-incomplete" d={linePath(pending)} strokeDasharray={INCOMPLETE_DASH} {...stroke} /> : null}
    </g>
  );
});

"use client";

import { memo } from "react";

import { CHART_TOKENS } from "../chart-theme";
import type { ChartLabels } from "./chart-labels";
import { AXIS_FONT } from "./geometry";
import type { ChartReference } from "./types";

/**
 * 参考线(折线 / 柱 / 条共用):数值参考线垂直于数值轴,分类参考线落在分类中心。
 * 折线 / 柱的数值轴是 y(`orientation="vertical"`),条图的数值轴是 x(`horizontal`)。
 */
export interface ReferenceFrame {
  orientation: "vertical" | "horizontal";
  /** 数值 → 沿数值轴的像素。 */
  valueAt: (value: number) => number;
  /** 分类标签 → 沿分类轴的中心像素;找不到为 undefined。 */
  categoryAt: (label: string) => number | undefined;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface Segment {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}

/** 参考线是否横画(贯穿图区宽度)。 */
function isHorizontal(reference: ChartReference, frame: ReferenceFrame): boolean {
  return "value" in reference === (frame.orientation === "vertical");
}

function positionOf(reference: ChartReference, frame: ReferenceFrame): number | undefined {
  if ("value" in reference) return Number.isFinite(reference.value) ? frame.valueAt(reference.value) : undefined;
  return frame.categoryAt(reference.category);
}

/** 参考线端点;分类找不到 / 数值非有限时为 null。 */
export function referenceSegment(reference: ChartReference, frame: ReferenceFrame): Segment | null {
  const at = positionOf(reference, frame);
  if (at === undefined) return null;
  return isHorizontal(reference, frame) ? { x1: frame.left, x2: frame.right, y1: at, y2: at } : { x1: at, x2: at, y1: frame.top, y2: frame.bottom };
}

/** 数值参考线的值(轴范围要把它们包进去)。 */
export function referenceValues(references: readonly ChartReference[] | undefined): number[] {
  return (references ?? []).flatMap((reference) => ("value" in reference && Number.isFinite(reference.value) ? [reference.value] : []));
}

/** 读屏摘要分句:每条参考线一句(标签 + 格式化数值 / 分类名)。 */
export function referenceSummaries(references: readonly ChartReference[] | undefined, labels: ChartLabels, format: (value: number) => string): string[] {
  return (references ?? []).map((reference) =>
    labels.referenceSummary({ label: reference.label, value: "value" in reference ? format(reference.value) : reference.category }),
  );
}

function ReferenceMark({ reference, frame, index }: { reference: ChartReference; frame: ReferenceFrame; index: number }) {
  const segment = referenceSegment(reference, frame);
  if (!segment) return null;
  const horizontal = isHorizontal(reference, frame);
  return (
    <g data-part="chart-reference" data-reference-index={index} pointerEvents="none">
      <line {...segment} stroke={CHART_TOKENS.reference} strokeWidth={1} strokeDasharray="4 3" />
      {reference.label ? (
        <text
          x={horizontal ? segment.x2 : segment.x1 + 4}
          y={(horizontal ? segment.y1 : segment.y1 + AXIS_FONT) - 4}
          textAnchor={horizontal ? "end" : "start"}
          fill={CHART_TOKENS.reference}
          fontSize={AXIS_FONT}
        >
          {reference.label}
        </text>
      ) : null}
    </g>
  );
}

/** 全部参考线(`data-part="chart-reference"`,读屏不读:摘要里已报)。 */
export const ReferenceLines = memo(function ReferenceLines({ references, frame }: { references: readonly ChartReference[] | undefined; frame: ReferenceFrame }) {
  if (!references || references.length === 0) return null;
  return (
    <g aria-hidden="true">
      {references.map((reference, index) => (
        <ReferenceMark key={index} reference={reference} frame={frame} index={index} />
      ))}
    </g>
  );
});

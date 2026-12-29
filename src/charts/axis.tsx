"use client";

import { memo } from "react";

import { axisMoneyTicks, formatAxisInteger } from "../chart-format";
import { CHART_TOKENS } from "../chart-theme";
import { formatNumber } from "../format";
import { categoryTicks } from "./category-ticks";
import { AXIS_FONT, domainTicks, labelWidth, niceTicks, type NiceTicks } from "./geometry";
import type { ChartCategoryTick, ChartValueScale } from "./types";

export interface ValueAxis {
  /** 轴下沿(≤ 0;有负值时在 0 线以下)。 */
  min: number;
  /** 轴上沿(≥ 数据最大值)。 */
  max: number;
  step: number;
  ticks: number[];
  format: (value: number) => string;
  /** 刻度文字最宽的像素估算,用来定左 / 右侧留白。 */
  labelWidth: number;
}

function tickFormatter(scale: ChartValueScale, ticks: readonly number[], locale: string): (value: number) => string {
  if (scale === "money") return axisMoneyTicks(ticks, { locale });
  if (scale === "integer") return (value) => formatAxisInteger(value, locale);
  return (value) => formatNumber(value, { maxDecimals: 2, locale });
}

/** 已定好的刻度 → 带格式化与文字宽度的数值轴(副轴对齐主轴时用);`formatTick` 给了就用它。 */
export function axisFromTicks(nice: NiceTicks, scale: ChartValueScale, locale: string, formatTick?: (value: number) => string): ValueAxis {
  const format = formatTick ?? tickFormatter(scale, nice.ticks, locale);
  const widest = nice.ticks.reduce((acc, tick) => Math.max(acc, labelWidth(format(tick), AXIS_FONT)), 0);
  return { min: nice.min, max: nice.max, step: nice.step, ticks: nice.ticks, format, labelWidth: widest };
}

export interface ValueAxisOptions {
  /** 固定范围(`valueDomain`);缺省按数据取含 0 的「好看」刻度。 */
  domain?: readonly [number, number];
  /** 刻度格式化(`formatTick`);缺省按 `scale`。 */
  formatTick?: (value: number) => string;
}

/**
 * 数值轴:含 0 的「好看」刻度 + 一根轴一个单位的格式化(金额 万 / 亿 · K / M,计数整数)。
 * `rawMin` < 0 时轴向 0 线以下延伸,负值真实绘制。给了 `domain` 时轴固定在该范围(数据超出才延伸)。
 */
export function valueAxis(rawMax: number, scale: ChartValueScale, locale: string, rawMin = 0, options: ValueAxisOptions = {}): ValueAxis {
  const integer = scale === "integer";
  const nice = options.domain ? domainTicks(options.domain, rawMin, rawMax, { integer }) : niceTicks(rawMax, { integer, min: rawMin });
  return axisFromTicks(nice, scale, locale, options.formatTick);
}

/** 柱 / 条从 0 起画:固定范围也必须包含 0。 */
export function zeroBasedDomain(domain: readonly [number, number] | undefined): readonly [number, number] | undefined {
  return domain ? [Math.min(0, domain[0], domain[1]), Math.max(0, domain[0], domain[1])] : undefined;
}

/** 数值轴留白:刻度文字宽 + 8px 间距,下限 28。 */
export function valueAxisPad(axis: ValueAxis): number {
  return Math.max(28, Math.ceil(axis.labelWidth) + 8);
}

export interface AxisYProps {
  axis: ValueAxis;
  /** 数值 → y 像素。 */
  y: (value: number) => number;
  left: number;
  right: number;
  /** `start`(缺省)= 左侧刻度 + 网格线;`end` = 右侧副轴刻度,不画网格线(缺省与主轴网格对齐;组合图给了 `line.valueDomain` 时副轴刻度独立取,不与网格对齐)。 */
  side?: "start" | "end";
}

/**
 * 水平网格线 + 刻度文字(`data-axis-tick="y"`,副轴 `y2`)。轴跨过 0(有负值)时 0 线加深(`data-part="chart-zero"`)。
 * props 不变时不重渲染(悬停换高亮不重画轴)。
 */
export const AxisY = memo(function AxisY({ axis, y, left, right, side = "start" }: AxisYProps) {
  const end = side === "end";
  return (
    <g data-part={end ? "chart-axis-y2" : "chart-axis-y"} aria-hidden="true">
      {axis.ticks.map((tick) => {
        const at = y(tick);
        const zero = tick === 0 && axis.min < 0;
        return (
          <g key={tick}>
            {end ? null : <line data-part={zero ? "chart-zero" : undefined} x1={left} x2={right} y1={at} y2={at} stroke={zero ? CHART_TOKENS.reference : CHART_TOKENS.grid} strokeWidth={1} />}
            <text data-axis-tick={end ? "y2" : "y"} x={end ? right + 8 : left - 8} y={at + 3.5} textAnchor={end ? "start" : "end"} fill={CHART_TOKENS.axis} fontSize={AXIS_FONT}>
              {axis.format(tick)}
            </text>
          </g>
        );
      })}
    </g>
  );
});

export interface AxisXProps {
  labels: readonly string[];
  /** 每个分类的中心 x。 */
  centers: readonly number[];
  /** 图区左右沿:标签夹在其中,首尾标签不伸出图外。 */
  left: number;
  right: number;
  /** 文字基线 y。 */
  y: number;
  /** 宿主刻度文字(`categoryTick`):`null` = 该分类不写;缺省按日 / 月 / 季紧凑写法。 */
  tick?: ChartCategoryTick;
}

/**
 * 分类轴文字(`categoryTicks`):按估算文字宽度抽样,相邻标签不重叠、不因拥挤截断;首尾放得下时总保留,
 * 缺省文字时优先落在周期起点;首尾标签夹在图区内。提示框仍给完整标签。
 */
export const AxisX = memo(function AxisX({ labels, centers, left, right, y, tick }: AxisXProps) {
  return (
    <g data-part="chart-axis-x" aria-hidden="true">
      {categoryTicks(labels, centers, [left, right], tick).map(({ index, text, x }) => (
        <text key={`${index}-${labels[index] ?? ""}`} data-axis-tick="x" x={x} y={y} textAnchor="middle" fill={CHART_TOKENS.axis} fontSize={AXIS_FONT}>
          {text}
        </text>
      ))}
    </g>
  );
});

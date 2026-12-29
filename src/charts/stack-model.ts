"use client";

import { useMemo } from "react";

import { chartSummary, incompleteSummary, pointTooltip, type ChartShell } from "./chart-shell";
import type { Point2D } from "./geometry";
import type { ChartInteractionModel } from "./interaction";
import type { CategoryStacks } from "./series-geometry";
import { referenceSummaries } from "./reference-lines";
import type { ChartTooltipContent } from "./tooltip";
import type { ChartReference } from "./types";

/** 柱 / 条共用:分类堆叠 → 提示框、键盘模型与读屏摘要(悬停 / 键盘的下标 = `segment.order`)。 */
export interface StackModelOptions {
  unitLabel: string | undefined;
  stacked: boolean;
  /** 第一个未完成期的分类序号(-1 = 无)。 */
  incomplete: number;
}

/** 第 `order` 段的提示框:分类 · 序列 · 值;堆叠时加分类合计,未完成期加标注。 */
export function stackTooltip(stacks: CategoryStacks, order: number, shell: ChartShell, options: StackModelOptions): ChartTooltipContent | null {
  const segment = stacks.segments[order];
  const category = segment ? stacks.categories[segment.category] : undefined;
  if (!segment || !category) return null;
  const incomplete = options.incomplete >= 0 && segment.category >= options.incomplete;
  const detail = options.stacked ? shell.labels.total(shell.format(category.total)) : undefined;
  return pointTooltip(segment.point, segment.value, shell, options.unitLabel, { incomplete, detail });
}

/** 键盘 / 指针共用的交互模型;`anchorOf` 给出第 `order` 段的中心(SVG 坐标)。 */
export function useStackModel(stacks: CategoryStacks, shell: ChartShell, options: StackModelOptions, anchorOf: (order: number) => Point2D | null): ChartInteractionModel {
  const { unitLabel, stacked, incomplete } = options;
  return useMemo(
    () => ({
      count: stacks.segments.length,
      contentOf: (order) => stackTooltip(stacks, order, shell, { unitLabel, stacked, incomplete }),
      anchorOf,
    }),
    [stacks, shell, unitLabel, stacked, incomplete, anchorOf],
  );
}

/** 读屏摘要:按分类(堆叠时用分类合计)报最高 / 最低与负值项数,再拼未完成期与参考线。 */
export function stackSummary(stacks: CategoryStacks, shell: ChartShell, incomplete: number, references?: readonly ChartReference[]): string | null {
  const items = stacks.categories.map((category) => ({ label: category.label, value: category.total }));
  const labels = stacks.categories.map((category) => category.label);
  return chartSummary(items, shell, [incompleteSummary(labels, incomplete, shell), ...referenceSummaries(references, shell.labels, shell.format)]);
}

"use client";

import type { CSSProperties } from "react";

import { Skeleton } from "../primitives/skeleton";
import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";

import { TEMPLATE_LABEL_CATALOG, type TemplateLabels } from "./template-labels";
import { CARD_GUTTER } from "./template-parts";

/**
 * 指标骨架高度 = 带页脚(涨跌 / 对比文字 / 趋势)的 StatCard,随「行距」:上下内边距 2 × `--ui-card-pad` + 两道槽间距 2 × `--ui-gap-sm`
 * + 固定部分 90px(标题行 28 + 数值层 32 + 页脚带 28 + 上下边框 2)→ 紧凑 114 / 适中 122 / 宽松 138px。
 * 工作台指标卡几乎都带页脚,数据落地时指标行不跳。CSS 长度(交给 `Skeleton height`),不是数字。
 */
export const WORKBENCH_SKELETON_KPI_HEIGHT = "calc(2 * var(--ui-card-pad, 8px) + 2 * var(--ui-gap-sm, 4px) + 90px)";
const KPI_HEIGHT_VAR = "--easy-workbench-kpi-skeleton-h";
/** 主区 / 侧区骨架卡高度(px):与工作台常见卡片同量级,数据落地时主体不大幅跳动。 */
const MAIN_HEIGHTS = [192, 128] as const;
const SIDE_HEIGHTS = [160, 96] as const;
const KPI_COUNT = 4;

function Column({ heights, className }: { heights: readonly number[]; className: string }) {
  return (
    <div className={`flex min-w-0 flex-col ${CARD_GUTTER} ${className}`.trim()}>
      {heights.map((height) => (
        <Skeleton key={height} shape="rect" radius="surface" height={height} />
      ))}
    </div>
  );
}

/**
 * 工作台主体的缺省骨架:与真实主体同形(指标行 → ws-lg 起 2:1 主区 / 侧区),页头不在其中。
 * 宿主要更贴近自己卡片的形状时经 `WorkbenchTemplate skeleton` 换掉。读屏听到目录里的「加载中」。
 */
export function WorkbenchSkeleton({ labels: labelsProp, locale, testId }: { labels?: Partial<TemplateLabels>; locale?: UiLocale; testId?: string }) {
  const labels = useDefaultLabels(TEMPLATE_LABEL_CATALOG, labelsProp, locale);
  return (
    <div className={`flex min-w-0 flex-col ${CARD_GUTTER}`} aria-busy="true" data-part="template-skeleton" data-test-id={testId}>
      <span className="sr-only">{labels.loading}</span>
      {/* 高度公式写在指标行的自定义属性上,骨架块引用它:一处定义,四块同高。 */}
      <div className={`grid grid-cols-2 ${CARD_GUTTER} ws-md:grid-cols-4`} style={{ [KPI_HEIGHT_VAR]: WORKBENCH_SKELETON_KPI_HEIGHT } as CSSProperties}>
        {Array.from({ length: KPI_COUNT }, (_, index) => (
          <Skeleton key={index} shape="rect" radius="surface" height={`var(${KPI_HEIGHT_VAR})`} />
        ))}
      </div>
      <div className={`grid grid-cols-1 ${CARD_GUTTER} ws-lg:grid-cols-3 ws-lg:items-start`}>
        <Column heights={MAIN_HEIGHTS} className="ws-lg:col-span-2" />
        <Column heights={SIDE_HEIGHTS} className="" />
      </div>
    </div>
  );
}

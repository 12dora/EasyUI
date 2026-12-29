"use client";

import type { UiLocale } from "../label-locale";
import type { ReactNode } from "react";

import { useDefaultLabels } from "../use-default-labels";
import { PENDING_LABEL_LABEL_CATALOG, type PendingLabelLabels } from "./pending-label-labels";

export type { PendingLabelLabels } from "./pending-label-labels";
import { Skeleton } from "./skeleton";

export interface PendingLabelProps {
  /** 已取回的名字;`undefined` / `null` 视为还没到,画闪烁占位。绝不传原始 id 进来充数。 */
  label?: ReactNode;
  /** 占位宽度(数字 = px),默认 96。 */
  width?: number | string;
  /** 占位出现前的延迟(同 `Skeleton delayMs`),默认 0:行内名字位通常一闪而过也要占住。 */
  delayMs?: number;
  labels?: Partial<PendingLabelLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  className?: string;
  testId?: string;
}

/**
 * 名字没到时的行内占位:闪烁文字条 + 读屏「加载中」;名字到了直接显示名字。
 * 用在「手里只有 id、名字异步取回」的位置(表格单元格、详情事实行、下拉已选值),避免露出原始 id。
 */
export function PendingLabel({ label, width = 96, delayMs = 0, labels: labelsProp, locale, className = "", testId }: PendingLabelProps) {
  const labels = useDefaultLabels(PENDING_LABEL_LABEL_CATALOG, labelsProp, locale);
  if (label !== undefined && label !== null) {
    return (
      <span className={className || undefined} data-test-id={testId}>
        {label}
      </span>
    );
  }
  return (
    <span
      data-part="label-pending"
      aria-busy="true"
      className={`inline-flex items-center align-middle ${className}`.trim()}
      data-test-id={testId}
    >
      <Skeleton shape="text" lines={1} width={width} delayMs={delayMs} testId={testId ? `${testId}-skeleton` : undefined} />
      <span className="sr-only">{labels.loading}</span>
    </span>
  );
}

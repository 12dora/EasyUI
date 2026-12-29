"use client";

import type { CSSProperties, ReactNode } from "react";

import { FormGridFrame, FormGridScope, useFormGridCellProps, type FormGridGap, type FormGridMinSpan, type FormGridSpan } from "./form-grid-frame";

export {
  FORM_COLUMN_MIN,
  FORM_GRID_GAP_VAR,
  FormGridFrame,
  FormGridScope,
  formGridSpanClass,
  useFormGridCellProps,
  useFormGridSpanClass,
  useInFormGrid,
  type FormGridCellProps,
  type FormGridFrameProps,
  type FormGridGap,
  type FormGridMinSpan,
  type FormGridSpan,
} from "./form-grid-frame";
export { FormSection, type FormSectionProps, type FormSectionSurface } from "./form-grid-section";
export type { FormSectionLabels } from "./form-grid-section-labels";

export interface FormGridProps {
  children: ReactNode;
  /** 行距与列距(同一个 G),缺省 `md`;走「行距」偏好的 `--ui-gap-*`。 */
  gap?: FormGridGap;
  className?: string;
  /** 合并到根节点 style(在 `--form-col` / `--form-gap` 之后,可局部改写;`--form-col` 不超过 14rem,见 `form-grid-frame.tsx`)。 */
  style?: CSSProperties;
  testId?: string;
}

/**
 * 表单字段栅格(等宽列栅格):列最小 12rem、按容器宽取整后等分拉伸铺满,字段按 `span` 跨 1 / 2 列或整行,按源码顺序排、放不下换行;
 * 格子不长过自己的跨度,行尾剩下的列留空,所以上下行、上下分组的字段边缘都在同一套列线上。
 * 几何见 `form-grid-frame.tsx`。栅格里不占整行的 Field 保留一行标签带(无标签也留空位;长标签单行截断、悬停看全文),同排控件顶边对齐;
 * 无标签字段所在视觉行没有带标签的格子时(如被整行项挤到独占一行),栅格按实际分行收起它的空带(`form-grid-frame.tsx` 的 `useFormGridUnlabeledRows`)。
 */
export function FormGrid({ children, gap = "md", className, style, testId }: FormGridProps) {
  return (
    <FormGridFrame part="form-grid" gap={gap} className={className} style={style} testId={testId}>
      {children}
    </FormGridFrame>
  );
}

export interface FormGridItemProps {
  /** 跨度,同 Field 的 `span`(`1` / `2` / `full`);缺省 `full`(提示条、小标题、明细表这类非字段内容通常独占一行)。 */
  span?: FormGridSpan;
  /** 弹性下限,同 Field 的 `minSpan`(只对 `span={2}` 有意义)。 */
  minSpan?: FormGridMinSpan;
  className?: string;
  testId?: string;
  children: ReactNode;
}

/**
 * 栅格里非 Field 的子项(提示条、段内小标题、明细表、宿主自排的一块):按所在栅格取跨度类,与 Field 同一张表;
 * 不在栅格里时就是一个普通 div。里面的 Field 不再是栅格格子(不取跨度类、不强制标签带);要在里面再排字段就嵌一个 FormGrid。
 * 宿主不要再手拼 `col-span-*` 或容器查询类。
 */
export function FormGridItem({ span = "full", minSpan, className, testId, children }: FormGridItemProps) {
  const { className: spanClass, ...cellData } = useFormGridCellProps(span, minSpan);
  const classes = ["min-w-0", spanClass, className].filter(Boolean).join(" ");
  return (
    <div className={classes} data-part="form-grid-item" {...cellData} data-test-id={testId}>
      <FormGridScope value={false}>{children}</FormGridScope>
    </div>
  );
}

"use client";

import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { Skeleton } from "./skeleton";
import { SLIDE_OVER_LABEL_CATALOG } from "./slide-over-labels";

export interface SlideOverBodySkeletonProps {
  /** 给了就画同高的骨架块(面板高度不跳);不给画 `lines` 行文字条。数字 = px。 */
  minHeight?: number | string;
  /** 文字条行数,默认 3;给了 `minHeight` 时忽略。 */
  lines?: number;
  /** 读屏名;缺省取 `SLIDE_OVER_LABEL_CATALOG` 的「加载中」(按 `locale`)。 */
  label?: string;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  testId?: string;
}

/**
 * 正文加载占位:骨架撑住版式,读屏读到「加载中」(`role="status"` + `aria-busy`)。
 * `SlideOver` 的 `deferBody` 入场期间用的就是它;宿主在侧滑里按数据加载态换正文、或在页面区块里等数据时也可直接用。
 * 块骨架立即出现(与面板入场同帧,高度不跳);文字条沿用 `Skeleton` 的延迟(快速加载不闪)。
 */
export function SlideOverBodySkeleton({ minHeight, lines, label, locale, testId }: SlideOverBodySkeletonProps) {
  const labels = useDefaultLabels(SLIDE_OVER_LABEL_CATALOG, undefined, locale);
  const block = minHeight !== undefined;
  return (
    <div style={block ? { minHeight } : undefined} role="status" aria-busy="true" aria-label={label ?? labels.loading} data-part="slide-over-body-skeleton" data-test-id={testId}>
      {block ? <Skeleton shape="rect" height={minHeight} radius="surface" delayMs={0} /> : <Skeleton lines={lines} />}
    </div>
  );
}

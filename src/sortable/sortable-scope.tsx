"use client";

/**
 * 一组可排序行的根:建控制器、挂读屏播报区,不渲染任何外框。`SortableList` 与表格的 `sortable` 都用它;
 * 宿主自己的行结构(卡片栅格之外的纵向列表、`<tbody>`)在里面用 `useSortableRow`。
 */

import type { ReactNode } from "react";

import { useMotion, useMotionDomLevel, type MotionProp, type MotionSpec } from "../motion-policy";
import { SortContext, useSortableController, type SortableOptions } from "./sortable-controller";
import { SortLiveRegion } from "./sortable-handle";

export interface SortableScopeProps extends SortableOptions {
  /**
   * 拖动中其余行让位的位移动效(`state` 档)。只在动效全开时位移;`subtle` / `none` / 系统减少动态
   * 时不位移,只画插入线。
   */
  motion?: MotionProp;
  children: ReactNode;
}

/** 位移动效:只有动效全开(DOM 档位 default 且未减少动态)才有规格。 */
export function useSortDisplacement(motion: MotionProp | undefined): MotionSpec | null {
  const spec = useMotion("state", motion);
  const level = useMotionDomLevel(motion);
  return level === "default" ? spec : null;
}

export function SortableScope({ motion, children, ...options }: SortableScopeProps) {
  const controller = useSortableController(options, useSortDisplacement(motion));
  return (
    <SortContext.Provider value={controller}>
      {children}
      <SortLiveRegion controller={controller} />
    </SortContext.Provider>
  );
}

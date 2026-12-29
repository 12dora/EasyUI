"use client";

/**
 * 表格 / 卡片形态的唯一判定(DataTable / ClientTable 共用),与 Card `phoneSurface="plain"` 读同一个
 * `useCompactLayout()`:卡片列表不会套在带框的卡片里,桌面表格也不会落在没有外框的表面上。
 */

import { useCompactLayout } from "../primitives/use-compact-layout";

/**
 * - `"auto"`(默认):紧凑版式(工作区 / 所在 Dialog、SlideOver 窄于 ws-md;AppShell 之外按视口 < 48rem)下换卡片;
 * - `"table"`:始终是表格(窄处横向滚动)。
 * 要在宽处也出卡片,用 `<CompactLayoutProvider compact>` 包住。
 */
export type TableMobileMode = "table" | "auto";

/** 当前是否渲染卡片形态。 */
export function useCardsMode(mobile: TableMobileMode | undefined): boolean {
  const compact = useCompactLayout();
  return mobile !== "table" && compact;
}

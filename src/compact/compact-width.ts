"use client";

import { createContext, useContext } from "react";

/** 紧凑外壳内容列(= 工作区)最大宽度;`"full"` 不限宽。 */
export type CompactAppFrameMaxWidth = "lg" | "xl" | "2xl" | "full";

/** 完整字面量,Tailwind 才扫描得到。 */
export const COMPACT_MAX_WIDTH_CLASS: Record<CompactAppFrameMaxWidth, string> = {
  lg: "max-w-lg",
  xl: "max-w-xl",
  "2xl": "max-w-2xl",
  full: "max-w-none",
};

/** CompactAppFrame 发布自己的 `maxWidth`,框内 BottomTabBar 不传 `maxWidth` 时与内容列对齐。 */
const CompactWidthContext = createContext<CompactAppFrameMaxWidth>("xl");

export const CompactWidthProvider = CompactWidthContext.Provider;

export function useCompactMaxWidth(): CompactAppFrameMaxWidth {
  return useContext(CompactWidthContext);
}

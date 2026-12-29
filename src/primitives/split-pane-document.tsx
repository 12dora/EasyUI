"use client";

/**
 * SplitPane `mode="document"`:一页一个滚动根(最近的滚动祖先:AppShell 下是 `<main>`,否则视口)。
 * 主栏走文档流、不自滚;侧栏在并排时 `sticky`,封顶 = 滚动口可视高度 − 吸顶起点 − 16px,超出部分侧栏内部滚动。
 * 窄工作区单列,侧栏 `min-w-0` 防止横向条目撑出整页横滚;此时侧栏不吸顶、不封顶,
 * 侧栏里的 SectionNav 随之换成胶囊条(`SplitSideScope`)。
 */
import { useRef, type CSSProperties, type ReactNode } from "react";

import { SplitSideScope, useSplitStacked } from "./split-pane-side-scope";
import { useMainBand } from "./use-main-band";

export type SplitStackBelow = "ws-md" | "ws-lg";

export interface SplitPaneDocumentProps {
  side: ReactNode;
  main: ReactNode;
  sideWidth: string;
  sidePosition: "left" | "right";
  stackBelow: SplitStackBelow;
  gapClass: string;
  sideStickyTop?: number | string;
  testId?: string;
}

// Static class strings so Tailwind can see every variant.
const DOC_DESKTOP_CLASS = {
  "ws-md": {
    grid: "ws-md:grid-cols-[var(--easy-split-cols)]",
    side: "ws-md:sticky ws-md:top-[var(--easy-split-top)] ws-md:max-h-[calc(var(--easy-split-band,100dvh)-var(--easy-split-top)-16px)] ws-md:overflow-y-auto ws-md:overscroll-contain",
  },
  "ws-lg": {
    grid: "ws-lg:grid-cols-[var(--easy-split-cols)]",
    side: "ws-lg:sticky ws-lg:top-[var(--easy-split-top)] ws-lg:max-h-[calc(var(--easy-split-band,100dvh)-var(--easy-split-top)-16px)] ws-lg:overflow-y-auto ws-lg:overscroll-contain",
  },
} as const;

export const SPLIT_BAND_VAR = "--easy-split-band";

export function stickyTopValue(top: number | string | undefined): string {
  if (top === undefined) return "0px";
  return typeof top === "number" ? `${top}px` : top;
}

export function SplitPaneDocument(p: SplitPaneDocumentProps) {
  const sideRef = useRef<HTMLDivElement>(null);
  useMainBand(sideRef, SPLIT_BAND_VAR);
  const stacked = useSplitStacked(sideRef, p.stackBelow);
  const desktop = DOC_DESKTOP_CLASS[p.stackBelow];
  const cols = p.sidePosition === "right" ? `minmax(0,1fr) ${p.sideWidth}` : `${p.sideWidth} minmax(0,1fr)`;
  const style = { "--easy-split-cols": cols, "--easy-split-top": stickyTopValue(p.sideStickyTop) } as unknown as CSSProperties;
  const sidePane = (
    <div key="side" ref={sideRef} data-part="split-pane-side" className={`flex min-w-0 flex-col self-start ${desktop.side}`}>
      <SplitSideScope stacked={stacked}>{p.side}</SplitSideScope>
    </div>
  );
  const mainPane = (
    <div key="main" data-part="split-pane-main" className="flex min-w-0 flex-col">
      <SplitSideScope stacked={null}>{p.main}</SplitSideScope>
    </div>
  );
  return (
    <div
      data-part="split-pane"
      data-mode="document"
      data-side-position={p.sidePosition}
      data-test-id={p.testId}
      className={`grid grid-cols-1 items-start ${p.gapClass} ${desktop.grid}`}
      style={style}
    >
      {p.sidePosition === "right" ? [mainPane, sidePane] : [sidePane, mainPane]}
    </div>
  );
}

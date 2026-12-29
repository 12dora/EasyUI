/**
 * SplitPane — side + main panes with one shared, capped, viewport-derived height.
 *
 * Alignment principles (EasyUI alignment-by-construction):
 * 1. Sibling surfaces in a row are equal height; every surface is a flex column.
 * 2. Rows in a list share one leading column width set by the list.
 * 3. Optional content keeps its slot height (no conditional layout shifts).
 * 4. No widget is stretched to a sibling's content height: both panes get ONE
 *    capped height `clamp(min, 100dvh - chrome, max)` and scroll inside
 *    (children decide inner scroll; `CardBody scroll` helps).
 * 5. Typography only via tokens with fixed line-heights.
 *
 * Below `stackBelow` the panes stack, height is auto and no clamp applies. The side pane publishes
 * that stacked state (measured on the same `workspace` query container the CSS reads; `split-pane-side-scope.tsx`), so e.g. a `SectionNav` in the side turns into the pill strip
 * exactly when the panes stack, whatever `stackBelow` is.
 *
 * `mode="document"` (see split-pane-document.tsx): one scroll root (the shell `<main>`),
 * the side column is sticky and capped to the main band, the main column flows with the page.
 */
import type { CSSProperties, ReactNode } from "react";

import { SplitPaneDocument } from "./split-pane-document";
import { SplitSidePane, SplitSideScope } from "./split-pane-side-scope";

export { useMainBand } from "./use-main-band";
export type { MainBand, UseMainBandOptions } from "./use-main-band";

/** `panes`: both panes capped and scrolling inside; `document`: sticky side + page-flow main. */
export type SplitPaneMode = "panes" | "document";

export interface SplitPaneProps {
  side: ReactNode;
  main: ReactNode;
  /** Side column width; default "22rem". */
  sideWidth?: string;
  sidePosition?: "left" | "right";
  /** Default "panes". */
  mode?: SplitPaneMode;
  /**
   * document only: sticky offset of the side column, measured from the scroll root's content box
   * (below its top padding — that is where `position: sticky` starts), so `0` keeps the root's padding.
   * Number → px; string is written as CSS (e.g. `var(--page-nav-top, 0px)`). Default 0.
   */
  sideStickyTop?: number | string;
  /** panes only (height / chromeOffset / minHeight / maxHeight). */
  height?: "viewport" | "auto";
  /** Space taken by shell chrome; default "var(--easy-shell-chrome, 12rem)". */
  chromeOffset?: string;
  minHeight?: string;
  maxHeight?: string;
  stackBelow?: "ws-md" | "ws-lg";
  gap?: "md" | "lg";
  testId?: string;
}

// Static class strings so Tailwind can see every variant.
const DESKTOP_CLASS = {
  "ws-md": {
    grid: "ws-md:grid-cols-[var(--easy-split-cols)]",
    height: "ws-md:h-[var(--easy-split-h)]",
  },
  "ws-lg": {
    grid: "ws-lg:grid-cols-[var(--easy-split-cols)]",
    height: "ws-lg:h-[var(--easy-split-h)]",
  },
} as const;

// 两档都随「行距」偏好:md = 组内缝 `--ui-gap-sm`(4 / 4 / 8),lg = 卡片列缝 `--ui-gap-lg`(8 / 12 / 16)。
const GAP_CLASS = { md: "gap-[var(--ui-gap-sm,4px)]", lg: "gap-[var(--ui-gap-lg,8px)]" } as const;

const PANE_CLASS = "flex min-h-0 min-w-0 flex-col overflow-hidden";

export function splitPaneHeight(chromeOffset: string, minHeight: string, maxHeight: string): string {
  return `clamp(${minHeight}, calc(100dvh - ${chromeOffset}), ${maxHeight})`;
}

const SPLIT_DEFAULTS = {
  sideWidth: "22rem",
  sidePosition: "left",
  height: "viewport",
  chromeOffset: "var(--easy-shell-chrome, 12rem)",
  minHeight: "32rem",
  maxHeight: "52rem",
  stackBelow: "ws-lg",
  gap: "md",
} as const satisfies Partial<SplitPaneProps>;

type ResolvedSplitPaneProps = Omit<SplitPaneProps, keyof typeof SPLIT_DEFAULTS> &
  Required<Pick<SplitPaneProps, keyof typeof SPLIT_DEFAULTS>>;

/** Inline grid template + capped height variables. */
function splitPaneStyle(p: ResolvedSplitPaneProps): CSSProperties {
  const cols = p.sidePosition === "right" ? `minmax(0,1fr) ${p.sideWidth}` : `${p.sideWidth} minmax(0,1fr)`;
  const capped = p.height === "viewport" ? { "--easy-split-h": splitPaneHeight(p.chromeOffset, p.minHeight, p.maxHeight) } : {};
  return { "--easy-split-cols": cols, ...capped } as unknown as CSSProperties;
}

/** Root classes: one stacked column below `stackBelow`, the template (and cap) at/above it. */
function splitPaneClasses(p: ResolvedSplitPaneProps): string {
  const desktop = DESKTOP_CLASS[p.stackBelow];
  const height = p.height === "viewport" ? [desktop.height] : [];
  return ["grid grid-cols-1", GAP_CLASS[p.gap], desktop.grid, ...height].join(" ");
}

export function SplitPane(props: SplitPaneProps) {
  const p: ResolvedSplitPaneProps = { ...SPLIT_DEFAULTS, ...props };
  if (p.mode === "document") {
    return (
      <SplitPaneDocument
        side={p.side}
        main={p.main}
        sideWidth={p.sideWidth}
        sidePosition={p.sidePosition}
        stackBelow={p.stackBelow}
        gapClass={GAP_CLASS[p.gap]}
        sideStickyTop={p.sideStickyTop}
        testId={p.testId}
      />
    );
  }
  const sidePane = (
    <SplitSidePane key="side" stackBelow={p.stackBelow} className={PANE_CLASS}>
      {p.side}
    </SplitSidePane>
  );
  const mainPane = (
    <div key="main" data-part="split-pane-main" className={PANE_CLASS}>
      <SplitSideScope stacked={null}>{p.main}</SplitSideScope>
    </div>
  );
  const panes = p.sidePosition === "right" ? [mainPane, sidePane] : [sidePane, mainPane];
  return (
    <div
      data-part="split-pane"
      data-mode="panes"
      data-side-position={p.sidePosition}
      data-test-id={p.testId}
      className={splitPaneClasses(p)}
      style={splitPaneStyle(p)}
    >
      {panes}
    </div>
  );
}

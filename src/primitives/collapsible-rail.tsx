"use client";

import { useEffect, useState, type CSSProperties, type ReactNode, type TransitionEvent } from "react";
import { DURATION } from "../motion";
import { useMotion, useMotionDomLevel, type MotionProp } from "../motion-policy";

/** Width collapse length (ms) — matches `.easy-rail` / `--duration-base` (DURATION.base). */
export const COLLAPSIBLE_RAIL_MS = Math.round(DURATION.base * 1000);

export interface CollapsibleRailProps {
  open: boolean;
  /** Which edge of the layout the rail is docked to; content stays anchored to that edge while the width animates. */
  side?: "left" | "right";
  /** Open width as any CSS length (`"22rem"`, `"min(24rem, 30vw)"`). The content box keeps this width while collapsing. */
  width?: string;
  /** Keep the closed rail (and its children's state) mounted, `inert` + `aria-hidden`. Default false: unmount after exit. */
  keepMounted?: boolean;
  /** Element of the outer (animated) box. Default `div`; docked side panels usually want `aside`. */
  as?: "div" | "aside" | "nav" | "section";
  /** Classes for the fixed-width content box (borders, background, flex column …). */
  className?: string;
  "aria-label"?: string;
  children: ReactNode;
  /** Test id on the outer animated box. */
  testId?: string;
  /** 宽度收放动效:缺省跟随最近的 `<MotionPolicy>`(与系统「减少动态」);`"none"` 直接切换。 */
  motion?: MotionProp;
}

/**
 * present = in the DOM; shown = rendered in the open geometry.
 * Opening mounts collapsed first and flips to open on the next frame so the width
 * transition has a start value (CollapseReveal mounts already open, so its enter never
 * animates). Closing keeps the node until the width transition ends (timer fallback).
 * Reduced motion / MotionPolicy none / motion="none": both directions switch synchronously — no blank frame, no lingering node.
 */
function useRailState(open: boolean, keepMounted: boolean, reduced: boolean) {
  const [present, setPresent] = useState(open || keepMounted);
  const [shown, setShown] = useState(open);
  const [lastOpen, setLastOpen] = useState(open);
  if (lastOpen !== open) {
    // Render-phase sync (React "adjust state on prop change"): effects only drive the timing.
    // Opening shows at once only under reduced motion; otherwise the next frame flips it.
    setLastOpen(open);
    setShown(open && reduced);
    if (open || keepMounted) setPresent(true);
    else if (reduced) setPresent(false);
  }
  if (keepMounted && !present) setPresent(true);
  return { present, setPresent, shown, setShown };
}

function useRailPresence(open: boolean, keepMounted: boolean, reduced: boolean) {
  const { present, setPresent, shown, setShown } = useRailState(open, keepMounted, reduced);
  const exiting = present && !open && !keepMounted;
  useEffect(() => {
    if (!exiting) return;
    const timer = window.setTimeout(() => setPresent(false), reduced ? 0 : COLLAPSIBLE_RAIL_MS);
    return () => window.clearTimeout(timer);
  }, [exiting, reduced]);

  useEffect(() => {
    if (!present || !open || shown || reduced) return;
    // Flip to open one frame after mounting collapsed: same-frame mount + open has no start value.
    const frame = window.requestAnimationFrame(() => setShown(true));
    return () => window.cancelAnimationFrame(frame);
  }, [open, present, reduced, shown]);

  const finishExit = () => {
    if (exiting) setPresent(false);
  };
  return { present, shown: shown || (open && reduced), finishExit };
}

/** Attributes that follow the rendered geometry: closed (or not yet opened) = inert + aria-hidden. */
function railStateAttrs(shown: boolean, side: "left" | "right") {
  const state = shown ? "open" : "closed";
  return {
    className: `easy-rail easy-rail-${side} easy-rail-${state}`,
    "data-open": shown ? "true" : "false",
    ...(shown ? {} : { "aria-hidden": true as const, inert: true as const }),
  };
}

function innerClassName(className: string | undefined): string {
  return `easy-rail-inner ${className ?? ""}`.trim();
}

/**
 * Docked side panel that collapses its width (both open and close animate, CSS only —
 * `.easy-rail*` in theme.css, `--duration-base`). Closed = `inert` + `aria-hidden`;
 * unmounted after the exit unless `keepMounted`.
 */
export function CollapsibleRail({
  open,
  side = "right",
  width = "20rem",
  keepMounted = false,
  as: Tag = "div",
  className,
  "aria-label": ariaLabel,
  children,
  testId,
  motion,
}: CollapsibleRailProps) {
  const reduced = useMotion("state", motion) === null;
  const domLevel = useMotionDomLevel(motion);
  const { present, shown, finishExit } = useRailPresence(open, keepMounted, reduced);
  if (!present) return null;

  const onTransitionEnd = (event: TransitionEvent<HTMLElement>) => {
    if (event.target === event.currentTarget && event.propertyName === "width") finishExit();
  };
  return (
    <Tag
      data-test-id={testId}
      aria-label={ariaLabel}
      data-side={side}
      data-easy-motion={motion === undefined ? undefined : domLevel}
      style={{ "--easy-rail-width": width } as CSSProperties}
      onTransitionEnd={onTransitionEnd}
      {...railStateAttrs(shown, side)}
    >
      <div className={innerClassName(className)}>{children}</div>
    </Tag>
  );
}

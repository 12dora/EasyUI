"use client";

/** Drop target overlay shown while files are dragged over the browser body; fades in / out with the popover tokens. */
import { Icon } from "../icons/icon";
import { DURATION } from "../motion";
import { cn } from "../primitives/description-list-classes";
import { useExitPresence, useOverlayMotion } from "../primitives/use-overlay-motion";

const OVERLAY_CLASS =
  "pointer-events-none absolute inset-1 z-[2] flex flex-col items-center justify-center gap-2 rounded-[var(--radius-control)] border-2 border-dashed border-amber bg-paper/90 text-body text-ink";

/** No motion (policy none, also a context-only one, or reduced motion): no enter / exit class at all. */
function motionClass(animated: boolean, exiting: boolean): string | undefined {
  if (!animated) return undefined;
  return exiting ? "easy-popover-exit" : "easy-popover-enter";
}

export function FileDropOverlay({ open, text, testId }: { open: boolean; text: string; testId?: string }) {
  const motion = useOverlayMotion();
  const { present, exiting, onExitAnimationEnd } = useExitPresence(open, motion.exitMs(DURATION.fast), { exitAnimation: "easyPopoverOut" });
  if (!present) return null;
  return (
    <div
      className={cn(OVERLAY_CLASS, motionClass(motion.animated, exiting))}
      style={motion.style}
      data-easy-motion={motion.domLevel}
      data-test-id={testId}
      data-exiting={exiting || undefined}
      role={exiting ? undefined : "status"}
      aria-hidden={exiting || undefined}
      onAnimationEnd={onExitAnimationEnd}
    >
      <Icon glyph="upload" size={20} className="text-amber" />
      <span className="px-4 text-center">{text}</span>
    </div>
  );
}

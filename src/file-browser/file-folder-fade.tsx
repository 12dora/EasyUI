"use client";

/** Folder change motion of the FileBrowser body: the new listing fades in. */
import { useState, type ReactNode } from "react";

import { motionStyle, useMotion } from "../motion-policy";

/**
 * Opacity only, `MOTION.state` timing resolved through MotionPolicy in JS (so a context-only `none` policy and
 * reduced motion skip it too). Keyed by path, so `fade` is read once per folder; the first listing does not animate.
 */
export function FolderFade({ fade, children }: { fade: boolean; children: ReactNode }) {
  const spec = useMotion("state");
  const [entered] = useState(fade && spec !== null);
  // The live spec too: a policy switched to none mid-fade drops the class instead of finishing on CSS defaults.
  const animate = entered && spec !== null;
  return (
    <div className={animate ? "easy-motion-fade" : undefined} style={animate ? motionStyle(spec) : undefined} data-part="file-folder">
      {children}
    </div>
  );
}

/** True from the first path change on (render-phase state adjustment, no effect round trip). */
export function useNavigatedOnce(path: string): boolean {
  const [seen, setSeen] = useState(path);
  const [navigated, setNavigated] = useState(false);
  if (seen !== path) {
    setSeen(path);
    setNavigated(true);
  }
  return navigated;
}

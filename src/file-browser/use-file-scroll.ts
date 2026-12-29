"use client";

/**
 * Per-folder scroll memory of the FileBrowser body (the scroller is shared by every folder): Back / Forward put the
 * user where they left that folder, any other arrival starts at the top. The offset is applied once the destination
 * listing is in: while the host still shows the previous folder's entries or reports `loading`, it is re-applied
 * on every commit.
 */
import { useCallback, useLayoutEffect, useRef, type RefObject, type UIEvent } from "react";

export interface ScrollMemoryOptions {
  bodyRef: RefObject<HTMLElement | null>;
  path: string;
  entries: readonly unknown[];
  loading: boolean;
  /** Whether the arriving path is a Back / Forward target (read before history commits it). */
  returning: (path: string) => boolean;
}

interface PendingScroll {
  top: number;
  /** The previous folder's entries, still shown at the path change; null when the listing arrived with the path. */
  stale: readonly unknown[] | null;
}

export function useScrollMemory({ bodyRef, path, entries, loading, returning }: ScrollMemoryOptions): (event: UIEvent<HTMLElement>) => void {
  const saved = useRef(new Map<string, number>());
  const shown = useRef(path);
  const lastEntries = useRef(entries);
  const pending = useRef<PendingScroll | null>(null);
  useLayoutEffect(() => {
    if (shown.current !== path) {
      shown.current = path;
      const top = returning(path) ? (saved.current.get(path) ?? 0) : 0;
      pending.current = { top, stale: entries === lastEntries.current ? entries : null };
    }
    lastEntries.current = entries;
    const target = pending.current;
    const body = bodyRef.current;
    if (!target || !body) return;
    body.scrollTop = target.top;
    if (!loading && target.stale !== entries) pending.current = null;
  });
  return useCallback((event: UIEvent<HTMLElement>) => {
    saved.current.set(shown.current, event.currentTarget.scrollTop);
  }, []);
}

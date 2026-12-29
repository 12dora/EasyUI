"use client";

/**
 * Back / forward stack inside the FileBrowser. Every path the host renders is recorded; a path change the
 * component did not initiate through back / forward is a new visit and therefore drops the forward part.
 *
 * Back / forward only *request* the target (`onNavigate`); the index moves when the host's `path` prop
 * actually arrives there. A failed navigation (listing denied, path stays) leaves the history untouched.
 */
import { useCallback, useEffect, useRef, useState } from "react";

import { canGoBack, canGoForward, historyCurrent, historyGo, historyInit, historyVisit, type HistoryState } from "./file-browser-model";

export interface FileHistory {
  canBack: boolean;
  canForward: boolean;
  go: (delta: -1 | 1) => void;
  /** Whether `path` is the Back / Forward target in flight (true until the arrival is committed). */
  returning: (path: string) => boolean;
}

/** Applies an arrived `path`: the pending back / forward target commits its index, anything else is a visit. */
export function historyArrive(state: HistoryState, path: string, pending: HistoryState | null): HistoryState {
  if (pending && historyCurrent(pending) === path) return pending;
  return historyVisit(state, path);
}

export function useFileHistory(path: string, onNavigate: (path: string) => void): FileHistory {
  const [history, setHistory] = useState<HistoryState>(() => historyInit(path));
  const pending = useRef<HistoryState | null>(null);

  useEffect(() => {
    const requested = pending.current;
    pending.current = null;
    setHistory((current) => historyArrive(current, path, requested));
  }, [path]);

  const go = useCallback(
    (delta: -1 | 1) => {
      const next = historyGo(history, delta);
      const target = historyCurrent(next);
      if (next === history || target === undefined) return;
      pending.current = next;
      onNavigate(target);
    },
    [history, onNavigate],
  );

  const returning = useCallback((target: string) => pending.current !== null && historyCurrent(pending.current) === target, []);

  return { canBack: canGoBack(history), canForward: canGoForward(history), go, returning };
}

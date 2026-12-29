"use client";

/** Small state hooks of the FileBrowser: view (controlled / uncontrolled), roving focus, action runner. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { revealOption } from "./file-reveal";
import type { FileBrowserAction, FileBrowserView, FileEntry } from "./types";

export function useViewState(view: FileBrowserView | undefined, onViewChange?: (view: FileBrowserView) => void): [FileBrowserView, (view: FileBrowserView) => void] {
  const [inner, setInner] = useState<FileBrowserView>("list");
  const set = useCallback(
    (next: FileBrowserView) => {
      if (view === undefined) setInner(next);
      onViewChange?.(next);
    },
    [view, onViewChange],
  );
  return [view ?? inner, set];
}

export interface RovingFocus {
  /** The item that owns the tab stop (focused one, else the first). */
  tabKey: string | null;
  /** The item the user last focused / moved to; null before any (arrows then start at an edge). */
  current: string | null;
  /** Records the focused item; `move` also moves DOM focus to it after the render. */
  set: (key: string | null, move: boolean) => void;
  focusNow: () => void;
}

export function useRovingFocus(order: readonly string[], optionId: (index: number) => string): RovingFocus {
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const tabKey = focusKey !== null && order.includes(focusKey) ? focusKey : (order[0] ?? null);
  const latest = useRef({ tabKey, order, optionId });
  useLayoutEffect(() => {
    latest.current = { tabKey, order, optionId };
  });

  const focusNow = useCallback(() => {
    const { tabKey: key, order: keys, optionId: idOf } = latest.current;
    if (key === null) return;
    const option = document.getElementById(idOf(keys.indexOf(key)));
    if (!option) return;
    option.focus();
    revealOption(option);
  }, []);

  useEffect(() => {
    if (tick > 0) focusNow();
  }, [tick, focusNow]);

  const set = useCallback((key: string | null, move: boolean) => {
    setFocusKey(key);
    if (move) setTick((value) => value + 1);
  }, []);
  const current = focusKey !== null && order.includes(focusKey) ? focusKey : null;
  return { tabKey, current, set, focusNow };
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return typeof (value as PromiseLike<unknown> | null)?.then === "function";
}

/** Runs a host action with the current selection; while its promise is pending the action shows busy. */
export function useActionRunner(selection: readonly FileEntry[]): { busyKey: string | null; run: (action: FileBrowserAction) => void } {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  // 代号:只有最近一次运行的结局能清掉忙碌态(同一动作连点两次,先结束的那次不能把后一次的忙碌态清掉)。
  const generation = useRef(0);
  const run = useCallback(
    (action: FileBrowserAction) => {
      const result = action.onRun(selection);
      if (!isThenable(result)) return;
      const mine = (generation.current += 1);
      setBusyKey(action.key);
      const done = () => {
        if (generation.current === mine) setBusyKey(null);
      };
      // The host reports its own failures; the browser only clears the busy state.
      result.then(done, done);
    },
    [selection],
  );
  return { busyKey, run };
}

/** Calls `reset` whenever `path` changes after the first render. */
export function usePathReset(path: string, reset: () => void): void {
  const last = useRef(path);
  useEffect(() => {
    if (last.current === path) return;
    last.current = path;
    reset();
  }, [path, reset]);
}

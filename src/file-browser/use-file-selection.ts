"use client";

/**
 * Selection state of the FileBrowser: controlled (`selectedKeys` + `onSelectionChange`) or uncontrolled.
 * The range anchor always lives inside the component.
 */
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";

import { sameKeys, type SelectionState } from "./file-browser-model";

export interface FileSelectionOptions {
  selectedKeys?: readonly string[];
  onSelectionChange?: (keys: string[]) => void;
}

export interface FileSelection {
  state: SelectionState;
  /** Replaces the selection (and anchor); fires `onSelectionChange` only when the keys changed. */
  apply: (next: SelectionState) => void;
  /** Latest state for event handlers that run between renders (marquee moves). */
  latest: () => SelectionState;
}

const NO_KEYS: readonly string[] = [];

export function useFileSelection({ selectedKeys, onSelectionChange }: FileSelectionOptions): FileSelection {
  const [inner, setInner] = useState<readonly string[]>(NO_KEYS);
  const [anchor, setAnchor] = useState<string | null>(null);
  const controlled = selectedKeys !== undefined;
  const keys = selectedKeys ?? inner;
  const state = useMemo<SelectionState>(() => ({ keys, anchor }), [keys, anchor]);
  const ref = useRef(state);
  const callback = useRef(onSelectionChange);
  useLayoutEffect(() => {
    ref.current = state;
    callback.current = onSelectionChange;
  });

  const apply = useCallback(
    (next: SelectionState) => {
      const changed = !sameKeys(ref.current.keys, next.keys);
      ref.current = { keys: changed ? next.keys : ref.current.keys, anchor: next.anchor };
      setAnchor(next.anchor);
      if (!changed) return;
      if (!controlled) setInner(next.keys);
      callback.current?.([...next.keys]);
    },
    [controlled],
  );
  const latest = useCallback(() => ref.current, []);
  return { state, apply, latest };
}

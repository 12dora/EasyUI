"use client";

import { useEffect, useRef, useState } from "react";

import type { TreePickerLoad, TreePickerNode } from "./tree-picker-model";

export type TreeDataStatus = "loading" | "ready" | "failed";

export interface TreeData<T> {
  status: TreeDataStatus;
  nodes: readonly T[];
  retry: () => void;
}

const NONE: readonly never[] = [];

/** `data` 给了就直接用;否则挂载时调 `load`(只取最新的 load,不随引用变化重拉),失败可 `retry`。 */
export function useTreeData<T extends TreePickerNode>(load: TreePickerLoad<T> | undefined, data: readonly T[] | undefined): TreeData<T> {
  const loadRef = useRef(load);
  loadRef.current = load;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ status: TreeDataStatus; nodes: readonly T[] }>({ status: "loading", nodes: NONE });
  const external = data !== undefined;

  useEffect(() => {
    const run = loadRef.current;
    if (external || !run) return;
    const controller = new AbortController();
    setState((prev) => ({ status: "loading", nodes: prev.nodes }));
    run({ signal: controller.signal }).then(
      (nodes) => {
        if (!controller.signal.aborted) setState({ status: "ready", nodes });
      },
      () => {
        if (!controller.signal.aborted) setState({ status: "failed", nodes: NONE });
      },
    );
    return () => controller.abort();
  }, [attempt, external]);

  const retry = () => setAttempt((n) => n + 1);
  if (external) return { status: "ready", nodes: data, retry };
  if (!load) return { status: "ready", nodes: NONE, retry };
  return { ...state, retry };
}

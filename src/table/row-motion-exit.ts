"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type Key, type RefObject } from "react";

import type { MotionSpec } from "../motion-policy";
import type { PresenceEntry } from "../primitives/use-presence-list";
import { isListReplacement } from "./row-motion-enter";

/**
 * 行退场的簿记(useRowMotion 内部):两种口径合成一份「退场 key → 结束回调」,
 * 每个 key 只结束一次(animationend 先到就提前结束,否则兜底计时),
 * 整页替换判定,以及退场行带走的子行(树形子行与 `expandedRowRender` 展开行一起退)。
 */
export interface ExitTracker {
  /** key → 结束回调(自动口径调 usePresenceList 的 onExited,受控口径调宿主)。 */
  finishers: Map<string, () => void>;
  keys: Set<string>;
}

const NO_KEYS: readonly Key[] = [];

/** 合并两种口径的退场集合。 */
export function useExitTracker<T>(
  entries: ReadonlyArray<PresenceEntry<T>>,
  controlled: readonly Key[] | undefined,
  onExited: ((key: Key) => void) | undefined,
): ExitTracker {
  const keys = controlled ?? NO_KEYS;
  return useMemo(() => {
    const finishers = new Map<string, () => void>();
    for (const entry of entries) if (entry.exiting) finishers.set(entry.key, entry.onExited);
    for (const key of keys) finishers.set(String(key), () => onExited?.(key));
    return { finishers, keys: new Set(finishers.keys()) };
  }, [entries, keys, onExited]);
}

/** 每个退场 key 只结束一次:计时器按 key 管理(时长 + 余量;无动效为 0),退场途中的重渲染不重置。 */
export function useExitTimers(tracker: ExitTracker, fallbackMs: number): (key: string) => void {
  const latest = useRef(tracker);
  const done = useRef(new Set<string>());
  const timers = useRef(new Map<string, number>());
  useEffect(() => {
    latest.current = tracker;
  }, [tracker]);
  const finish = useCallback((key: string) => {
    if (done.current.has(key)) return;
    done.current.add(key);
    latest.current.finishers.get(key)?.();
  }, []);
  useEffect(() => {
    const active = timers.current;
    for (const [key, timer] of active) {
      if (tracker.keys.has(key)) continue;
      window.clearTimeout(timer);
      active.delete(key);
      done.current.delete(key);
    }
    for (const key of tracker.keys) {
      if (!active.has(key)) active.set(key, window.setTimeout(() => finish(key), fallbackMs));
    }
  }, [tracker, fallbackMs, finish]);
  useEffect(() => {
    const active = timers.current;
    return () => {
      for (const timer of active.values()) window.clearTimeout(timer);
      active.clear();
    };
  }, []);
  return finish;
}

interface ReplacedState {
  /** 上一个非空列表(空列表不当基线,同 useRowEnter)。 */
  baseline: readonly string[];
  /** 按内容比较:宿主每次渲染重建同样的行数组(过滤 / 分页)不算新列表,否则渲染期 setState 会死循环。 */
  signature: string;
  replaced: boolean;
}

const signatureOf = (keys: readonly string[]) => keys.join("\u0000");

/**
 * 这次的列表是不是整页替换(`isListReplacement`,与上一个非空列表比较)。渲染期派生(React「依上一次渲染派生状态」写法),
 * 退场列表在同一次渲染里就能据此不留旧行,不闪一帧;经过空列表再来新页时,还在退场的旧行也一并清掉,不混进新页。
 */
export function useListReplaced(keys: readonly string[]): boolean {
  const signature = signatureOf(keys);
  const [state, setState] = useState<ReplacedState>(() => ({ baseline: keys, signature, replaced: false }));
  if (state.signature === signature) return state.replaced;
  const replaced = isListReplacement(state.baseline, keys);
  setState({ baseline: keys.length > 0 ? keys : state.baseline, signature, replaced });
  return replaced;
}

const CONTAINER_EXIT_VARS = ["--eui-row-exit-duration", "--eui-row-exit-distance", "--eui-row-exit-ease"] as const;

function exitVarValues(spec: MotionSpec): readonly string[] {
  return [`${Math.round(spec.duration * 1000)}ms`, `${spec.distance}px`, `cubic-bezier(${spec.ease.join(", ")})`];
}

/**
 * 退场行带走的 `expandedRowRender` 展开行是相邻的兄弟 `<tr>`,继承不到退场行上的行内变量:
 * 把同一份退场规格写到容器(表格 / 卡片列表根节点)上,table.css 的相邻选择器读它,与退场行、JS 兜底计时同源。
 */
export function useContainerExitVars(containerRef: RefObject<HTMLElement | null>, spec: MotionSpec | null): void {
  useLayoutEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const values = spec ? exitVarValues(spec) : null;
    CONTAINER_EXIT_VARS.forEach((name, index) => {
      if (values) node.style.setProperty(name, values[index] ?? "");
      else node.style.removeProperty(name);
    });
  }, [containerRef, spec]);
}

const NONE: ReadonlySet<string> = new Set();

/** 退场行的全部后代 key(树形子行跟着父行一起退场;它们不单独结束,随父行移除)。 */
export function exitDescendants<T>(rows: readonly T[], exiting: ReadonlySet<string>, keyOf: (record: T) => string, field: string): ReadonlySet<string> {
  if (exiting.size === 0) return NONE;
  const out = new Set<string>();
  const visit = (list: unknown) => {
    if (!Array.isArray(list)) return;
    for (const child of list as T[]) {
      out.add(keyOf(child));
      visit((child as Record<string, unknown>)[field]);
    }
  };
  for (const row of rows) if (exiting.has(keyOf(row))) visit((row as Record<string, unknown>)[field]);
  return out.size === 0 ? NONE : out;
}

"use client";

/**
 * 单选组(`role="radiogroup"`)的键盘行为:只有选中项在 Tab 序列里(roving tabindex),
 * 方向键 / Home / End 移动焦点并同时选中(WAI-ARIA radio group 约定),整组禁用时不响应。
 *
 * 「选中」分两步:方向键只改**界面上的**选中(焦点 + 勾选跟着走),停手约 400ms 后才提交最后那个值
 * —— 外观设置每次提交都是一次写回(全站:重读 + PUT + toast;个人:PATCH),连按方向键不能每一步都写一次。
 * 指针点击 / 空格 / 回车(按钮原生 click)立即提交;焦点离开整组时把还没提交的值立即提交;卸载时丢弃。
 */
import { useCallback, useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";

/** 方向键停手多久后提交。 */
export const ROVING_COMMIT_DELAY_MS = 400;

function targetIndex(key: string, current: number, count: number): number | null {
  if (key === "ArrowRight" || key === "ArrowDown") return (current + 1) % count;
  if (key === "ArrowLeft" || key === "ArrowUp") return (current - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

export interface RovingRadio<T> {
  /** 界面上当前选中的值(方向键移动中尚未提交时 ≠ 传入的 selected)。 */
  current: T;
  /** 挂到每个选项上的 ref 回调。 */
  itemRef: (value: T) => (node: HTMLElement | null) => void;
  /** 挂到 radiogroup 根节点上。 */
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  /** 挂到 radiogroup 根节点上:焦点离开整组时提交还没提交的值。 */
  onBlur: (event: FocusEvent<HTMLElement>) => void;
  /** 选项的 onClick:立即提交(与已提交的值相同则不提交)。 */
  choose: (value: T) => void;
  /** 该选项是否在 Tab 序列里。 */
  tabIndexOf: (value: T) => 0 | -1;
}

/** 延迟提交:`defer` 记下值并重新计时,`commit` 立即提交(并清掉在等的值),卸载时丢弃在等的值。 */
function useDeferredCommit<T>(selected: T, onSelect: (value: T) => void) {
  const [preview, setPreview] = useState<{ value: T } | null>(null);
  const timer = useRef<number | null>(null);
  const latest = useRef({ selected, onSelect });
  useEffect(() => {
    latest.current = { selected, onSelect };
  }, [selected, onSelect]);
  const cancel = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const commit = useCallback(
    (value: T) => {
      cancel();
      setPreview(null);
      if (value !== latest.current.selected) latest.current.onSelect(value);
    },
    [cancel],
  );
  const defer = useCallback(
    (value: T) => {
      cancel();
      setPreview({ value });
      timer.current = window.setTimeout(() => commit(value), ROVING_COMMIT_DELAY_MS);
    },
    [cancel, commit],
  );
  const flush = useCallback(() => {
    if (timer.current !== null && preview) commit(preview.value);
  }, [commit, preview]);
  useEffect(() => cancel, [cancel]);
  return { visible: preview ? preview.value : selected, defer, commit, flush };
}

export function useRovingRadio<T>(values: readonly T[], selected: T, onSelect: (value: T) => void, disabled: boolean): RovingRadio<T> {
  const nodes = useRef(new Map<T, HTMLElement>());
  const itemRef = useCallback(
    (value: T) => (node: HTMLElement | null) => {
      if (node) nodes.current.set(value, node);
      else nodes.current.delete(value);
    },
    [],
  );
  const { visible, defer, commit, flush } = useDeferredCommit(selected, onSelect);
  const current = Math.max(0, values.indexOf(visible));
  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (disabled || values.length === 0) return;
      const next = targetIndex(event.key, current, values.length);
      if (next === null) return;
      event.preventDefault();
      const value = values[next] as T;
      nodes.current.get(value)?.focus();
      defer(value);
    },
    [current, defer, disabled, values],
  );
  const onBlur = useCallback(
    (event: FocusEvent<HTMLElement>) => {
      const to = event.relatedTarget;
      if (to instanceof Node && event.currentTarget.contains(to)) return;
      flush();
    },
    [flush],
  );
  const choose = useCallback((value: T) => (disabled ? undefined : commit(value)), [commit, disabled]);
  const tabIndexOf = useCallback((value: T): 0 | -1 => (values[current] === value ? 0 : -1), [current, values]);
  return { current: visible, itemRef, onKeyDown, onBlur, choose, tabIndexOf };
}

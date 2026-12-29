"use client";

/**
 * 侧滑窗的「打开哪一行 / 是否打开」状态,放在一个极小的外部 store 里(`useSyncExternalStore`)。
 *
 * 为什么:打开 / 关闭侧滑如果是页面组件里的 `useState`,一次行点击会让整页(表格、筛选栏、分段控件测量、日期格式化)
 * 同步重渲染,正好压在入场动画的第一帧上 → 肉眼可见的「顿一下」。
 * 改成:页面只拿一个引用稳定的 selection(`show` / `close` 永不变),只有 `<SlideOverHost>` 订阅它,
 * 行点击只重渲染侧滑子树。
 *
 * 用法:
 *   const selection = useSlideOverSelection<Row>();
 *   <DataTable onRowActivate={selection.show} ... />
 *   <SlideOverHost selection={selection}>{({ value, open }, close) => <RowSlideOver row={value} open={open} onClose={close} />}</SlideOverHost>
 *
 * 关闭只翻 `open`,`value` 保留到下一次打开:退场动画期间面板内容不塌。
 */
import { useState, useSyncExternalStore, type ReactNode } from "react";

export interface SlideOverState<T> {
  /** 最近一次打开的对象;关闭(含退场动画)期间保留。 */
  readonly value: T | null;
  readonly open: boolean;
}

export interface SlideOverSelection<T> {
  /** 打开并显示 `value`;引用稳定,可直接作为 `onRowActivate` / `onClick` 传下去。 */
  show: (value: T) => void;
  /** 关闭(保留 `value`);引用稳定。 */
  close: () => void;
  /** 关闭并清掉 `value`(如对象已被删除 / 回收)。 */
  clear: () => void;
  /** 在当前状态上改写(如打开后切换子视图);返回同一对象表示不变,不通知订阅者。 */
  update: (next: (current: SlideOverState<T>) => SlideOverState<T>) => void;
  /** 当前快照(事件处理里读,不订阅)。 */
  get: () => SlideOverState<T>;
  subscribe: (listener: () => void) => () => void;
}

const CLOSED: SlideOverState<never> = Object.freeze({ value: null, open: false });

/** 建一个 selection(不依赖 React,组件外也能用);组件里用 `useSlideOverSelection`。 */
export function createSlideOverSelection<T>(initial: SlideOverState<T> = CLOSED): SlideOverSelection<T> {
  let state = initial;
  const listeners = new Set<() => void>();
  const update = (next: (current: SlideOverState<T>) => SlideOverState<T>) => {
    const value = next(state);
    if (value === state) return;
    state = value;
    listeners.forEach((listener) => listener());
  };
  return {
    show: (value) => update(() => ({ value, open: true })),
    close: () => update((current) => (current.open ? { ...current, open: false } : current)),
    clear: () => update((current) => (current.open || current.value !== null ? CLOSED : current)),
    update,
    get: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** 每个组件实例一个 selection,整个生命周期引用不变(不会让任何 memo 失效)。 */
export function useSlideOverSelection<T>(initial?: SlideOverState<T>): SlideOverSelection<T> {
  const [selection] = useState(() => createSlideOverSelection<T>(initial));
  return selection;
}

/** 订阅 selection;只应在侧滑宿主(或确实要随侧滑变化的小组件)里调用。 */
export function useSlideOverState<T>(selection: SlideOverSelection<T>): SlideOverState<T> {
  return useSyncExternalStore(selection.subscribe, selection.get, selection.get);
}

export interface SlideOverHostProps<T> {
  selection: SlideOverSelection<T>;
  /** 渲染侧滑;`close` 即 `selection.close`,可直接给 `SlideOver` 的 `onClose`。 */
  children: (state: SlideOverState<T>, close: () => void) => ReactNode;
}

/** 侧滑宿主:唯一订阅 selection 的组件,打开 / 关闭只重渲染这里。 */
export function SlideOverHost<T>({ selection, children }: SlideOverHostProps<T>) {
  const state = useSlideOverState(selection);
  return <>{children(state, selection.close)}</>;
}

"use client";

import { useEffect, useSyncExternalStore } from "react";

// 副作用:运行时(同步或懒加载)被用到之前就装好 Animation.cancel 的 AbortError 补丁,不依赖 motion 包。
import "./motion-abort";

/** 异步 motion 运行时(见 `motion-runtime.tsx`)的模块形状;只取类型,不产生静态依赖。 */
export type MotionRuntime = typeof import("./motion-runtime");

let runtime: MotionRuntime | null = null;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();

/** 触发(并复用)一次加载;加载失败保持 null,调用方继续用静态等价节点。 */
export function loadMotionRuntime(): Promise<void> {
  pending ??= import("./motion-runtime").then(
    (module) => {
      runtime = module;
      listeners.forEach((listener) => listener());
    },
    () => undefined,
  );
  return pending;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * 取异步 motion 运行时:到位前返回 null(服务端与首次客户端渲染也是 null,水合一致),
 * 调用方此时渲染没有动画的静态等价节点;挂载后开始加载,到位后重渲染成动效版本。
 */
export function useMotionRuntime(): MotionRuntime | null {
  const loaded = useSyncExternalStore(subscribe, () => runtime, () => null);
  useEffect(() => {
    void loadMotionRuntime();
  }, []);
  return loaded;
}

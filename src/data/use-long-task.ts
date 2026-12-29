"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type LongTaskPhase = "idle" | "running" | "done" | "failed";

export interface LongTaskContext {
  /** 取消、reset 或卸载时被 abort;任务应把它传给 fetch 等可中止的调用。 */
  signal: AbortSignal;
  /** 上报进度,取值 0–1(越界会被截断,NaN 忽略)。 */
  setProgress(progress: number): void;
}

export interface LongTaskOptions<T> {
  /** 成功回调(宿主在这里弹 toast;hook 本身不依赖 toast)。取消/卸载后不会触发。 */
  onDone?(result: T): void;
  onError?(error: unknown): void;
}

export interface LongTask<T> {
  phase: LongTaskPhase;
  /** 0–1;running 中未上报、idle、failed 时为 null,done 时为 1。 */
  progress: number | null;
  error: unknown;
  result: T | null;
  /** 运行中重复 start 直接忽略并返回 undefined;失败/取消同样返回 undefined(错误见 `error`)。 */
  start(task: (ctx: LongTaskContext) => Promise<T>): Promise<T | undefined>;
  /** 中止运行中的任务并回到 idle。卸载或 Activity 隐藏时也会自动中止并回到 idle。 */
  cancel(): void;
  /** 回到 idle 并清空结果;运行中则一并中止。`done` 状态只会停留到 reset 或下一次 start。 */
  reset(): void;
}

interface State<T> {
  phase: LongTaskPhase;
  progress: number | null;
  error: unknown;
  result: T | null;
}

const IDLE = { phase: "idle", progress: null, error: null, result: null } as const;

function clampProgress(value: number): number | null {
  if (Number.isNaN(value)) return null;
  return Math.min(1, Math.max(0, value));
}

type Outcome<T> = { ok: true; result: T } | { ok: false; error: unknown };

/** 把任务结果收成值:回调不在 try 里调用,宿主回调抛错就不会被误判成任务失败。 */
async function settleTask<T>(task: (ctx: LongTaskContext) => Promise<T>, ctx: LongTaskContext): Promise<Outcome<T>> {
  try {
    return { ok: true, result: await task(ctx) };
  } catch (error) {
    return { ok: false, error };
  }
}

/** 宿主回调抛错一律吞掉:不能改变任务状态,也不能让 start() reject。 */
function notify<A>(callback: ((arg: A) => void) | undefined, arg: A): void {
  try {
    callback?.(arg);
  } catch {
    // 回调自身的异常属于宿主,hook 不负责。
  }
}

/** 长任务状态机:idle → running → done | failed,支持取消与卸载中止。 */
export function useLongTask<T>(options: LongTaskOptions<T> = {}): LongTask<T> {
  const [state, setState] = useState<State<T>>(IDLE);
  const activeRef = useRef<AbortController | null>(null);
  // 回调走 ref:宿主传内联函数也不会让 start 的身份变化。
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  const abortActive = useCallback(() => {
    activeRef.current?.abort();
    activeRef.current = null;
  }, []);

  // effect 清理不只在卸载时发生(Activity 隐藏、StrictMode 重跑也会):中止的同时回到 idle,
  // 否则被中止的任务不再回写状态,界面会永远停在 running。
  useEffect(
    () => () => {
      if (!activeRef.current) return;
      abortActive();
      setState(IDLE);
    },
    [abortActive],
  );

  const start = useCallback(async (task: (ctx: LongTaskContext) => Promise<T>): Promise<T | undefined> => {
    if (activeRef.current) return undefined;
    const controller = new AbortController();
    activeRef.current = controller;
    setState({ phase: "running", progress: null, error: null, result: null });
    const setProgress = (value: number) => {
      const next = clampProgress(value);
      if (controller.signal.aborted || next === null) return;
      setState((prev) => (prev.phase === "running" ? { ...prev, progress: next } : prev));
    };
    const outcome = await settleTask(task, { signal: controller.signal, setProgress });
    if (controller.signal.aborted) return undefined;
    activeRef.current = null;
    if (outcome.ok) {
      setState({ phase: "done", progress: 1, error: null, result: outcome.result });
      notify(optionsRef.current.onDone, outcome.result);
      return outcome.result;
    }
    setState({ phase: "failed", progress: null, error: outcome.error, result: null });
    notify(optionsRef.current.onError, outcome.error);
    return undefined;
  }, []);

  const cancel = useCallback(() => {
    if (!activeRef.current) return;
    abortActive();
    setState(IDLE);
  }, [abortActive]);

  const reset = useCallback(() => {
    abortActive();
    setState(IDLE);
  }, [abortActive]);

  return { ...state, start, cancel, reset };
}

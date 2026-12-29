"use client";

import { useEffect, type MutableRefObject } from "react";

/** 后台复查的触发策略(轮询 / 回到前台 / 窗口重新聚焦),由 `useAsyncData` 的选项解析而来。 */
export interface RefreshPolicy {
  /** 轮询间隔;null = 不轮询。 */
  pollMs: number | null;
  pauseWhenHidden: boolean;
  refetchOnFocus: boolean;
  /** 距上次成功多久算「已过期」:回到前台 / 聚焦时只有过期才重取,切一下标签页不会白白打一次请求。 */
  staleAfterMs: number;
}

export interface RefreshOptions {
  pollMs?: number;
  pauseWhenHidden?: boolean;
  refetchOnFocus?: boolean;
  staleAfterMs?: number;
}

/** 只认有限的正数,其余(0 / 负数 / NaN / 未给)一律视为不轮询。 */
function validPollMs(value: number | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

/** 默认:不轮询、不因聚焦重取;轮询时默认后台暂停;过期线默认等于轮询间隔(不轮询则恒为过期)。 */
export function resolveRefreshPolicy(options: RefreshOptions | undefined): RefreshPolicy {
  const pollMs = validPollMs(options?.pollMs);
  return {
    pollMs,
    pauseWhenHidden: options?.pauseWhenHidden ?? true,
    refetchOnFocus: options?.refetchOnFocus === true,
    staleAfterMs: options?.staleAfterMs ?? pollMs ?? 0,
  };
}

function pageHidden(): boolean {
  return typeof document !== "undefined" && document.visibilityState === "hidden";
}

/**
 * 页面事件共用一个 document `visibilitychange` / window `focus` 监听:引用计数,订阅者归零即摘掉。
 * 一个页面上有多个 `useAsyncData` 时不再各挂一对(与 clock.tsx 的共享计时器同一做法)。
 */
interface PageEventHub {
  readonly listeners: Set<() => void>;
  attach(): void;
  detach(): void;
}

function pageEventHub(attach: (dispatch: () => void) => void, detach: (dispatch: () => void) => void): PageEventHub {
  const listeners = new Set<() => void>();
  // 一个订阅者抛错不能截断其余订阅者:逐个调用,错误异步抛出(仍进全局错误上报)。
  const dispatch = () =>
    listeners.forEach((listener) => {
      try {
        listener();
      } catch (error) {
        queueMicrotask(() => {
          throw error;
        });
      }
    });
  return { listeners, attach: () => attach(dispatch), detach: () => detach(dispatch) };
}

const visibilityHub = pageEventHub(
  (dispatch) => document.addEventListener("visibilitychange", dispatch),
  (dispatch) => document.removeEventListener("visibilitychange", dispatch),
);
const focusHub = pageEventHub(
  (dispatch) => window.addEventListener("focus", dispatch),
  (dispatch) => window.removeEventListener("focus", dispatch),
);

function joinHub(hub: PageEventHub, listener: () => void): () => void {
  if (hub.listeners.size === 0) hub.attach();
  hub.listeners.add(listener);
  return () => {
    hub.listeners.delete(listener);
    if (hub.listeners.size === 0) hub.detach();
  };
}

interface Watch {
  policy: RefreshPolicy;
  /** 取一次数据(由加载 effect 登记;在途或已卸载时是空操作)。 */
  refresh: MutableRefObject<(() => void) | null>;
  /** 最近一次成功落地的时刻(毫秒时间戳)。 */
  fetchedAt: MutableRefObject<number>;
}

/** 挂上定时器与页面事件,返回清理函数。纯 DOM 逻辑,不碰 React 状态。 */
function watchRefresh({ policy, refresh, fetchedAt }: Watch): () => void {
  const { pollMs, pauseWhenHidden, refetchOnFocus, staleAfterMs } = policy;
  let timer: number | null = null;
  const run = () => refresh.current?.();
  const stop = () => {
    if (timer !== null) window.clearInterval(timer);
    timer = null;
  };
  const start = () => {
    if (pollMs !== null && timer === null) timer = window.setInterval(run, pollMs);
  };
  const revive = () => {
    if (Date.now() - fetchedAt.current >= staleAfterMs) run();
  };
  const onVisibility = () => {
    if (pageHidden()) {
      if (pauseWhenHidden) stop();
      return;
    }
    if (pauseWhenHidden || refetchOnFocus) revive();
    if (pauseWhenHidden) {
      // 回到前台重新计一个完整周期,避免刚补取完又被旧计时器紧跟着触发。
      stop();
      start();
    }
  };
  const onFocus = () => {
    if (!pageHidden()) revive();
  };
  if (!(pauseWhenHidden && pageHidden())) start();
  const leaveVisibility = joinHub(visibilityHub, onVisibility);
  const leaveFocus = refetchOnFocus ? joinHub(focusHub, onFocus) : null;
  return () => {
    stop();
    leaveVisibility();
    leaveFocus?.();
  };
}

/**
 * 轮询 / 前台恢复 / 聚焦触发的后台复查。只在 `enabled` 且配了 `pollMs` 或 `refetchOnFocus` 时挂载。
 * 每次触发都经 `refresh` 走「在途就跳过」的判断,请求之间不会重叠。
 */
export function useRefreshTriggers(enabled: boolean, policy: RefreshPolicy, refresh: Watch["refresh"], fetchedAt: Watch["fetchedAt"]): void {
  const { pollMs, pauseWhenHidden, refetchOnFocus, staleAfterMs } = policy;
  useEffect(() => {
    if (!enabled || (pollMs === null && !refetchOnFocus)) return undefined;
    return watchRefresh({ policy: { pollMs, pauseWhenHidden, refetchOnFocus, staleAfterMs }, refresh, fetchedAt });
  }, [enabled, pollMs, pauseWhenHidden, refetchOnFocus, staleAfterMs, refresh, fetchedAt]);
}

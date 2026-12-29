"use client";

import { createContext, useCallback, useContext, useState, useSyncExternalStore, type ReactNode } from "react";

import { SYSTEM_CLOCK, type AppClock } from "./clock-core";

const AppClockContext = createContext<AppClock>(SYSTEM_CLOCK);

/** 为子树提供应用时钟(演示固定日期、测试冻结时间、非默认时区)。 */
export function AppClockProvider({ clock, children }: { clock: AppClock; children: ReactNode }) {
  return <AppClockContext.Provider value={clock}>{children}</AppClockContext.Provider>;
}

/** 当前应用时钟;没有 Provider 时是真实时间 + Asia/Shanghai。 */
export function useAppClock(): AppClock {
  return useContext(AppClockContext);
}

/** 同一 (时钟, 间隔) 共用的计时器:引用计数,最后一个订阅者离开时清掉。 */
interface Ticker {
  now: Date;
  readonly listeners: Set<() => void>;
  timer: ReturnType<typeof setInterval> | null;
}

// 只在订阅(浏览器 effect)时登记,服务端渲染不会建计时器。
const tickers = new WeakMap<AppClock, Map<number, Ticker>>();

function hasTimer(intervalMs: number): boolean {
  // 间隔非正数 / 非有限时不起定时器,避免空转。
  return Number.isFinite(intervalMs) && intervalMs > 0;
}

function findTicker(clock: AppClock, intervalMs: number): Ticker | undefined {
  return tickers.get(clock)?.get(intervalMs);
}

function tick(clock: AppClock, ticker: Ticker): void {
  const next = clock.now();
  // 时刻没变(假时钟未拨动、固定时钟)保留原引用,不触发重渲染。
  if (next.getTime() === ticker.now.getTime()) return;
  ticker.now = next;
  ticker.listeners.forEach((listener) => listener());
}

/**
 * 加入 (clock, intervalMs) 的计时器。新建时取 clock.now() 作起点(调用方的首帧值可能已过时,如 Activity 隐藏后再显示);
 * 与调用方当前值同一毫秒时沿用其引用,免得多一次重渲染。
 */
function joinTicker(clock: AppClock, intervalMs: number, seed: Date, listener: () => void): () => void {
  let byInterval = tickers.get(clock);
  if (!byInterval) {
    byInterval = new Map();
    tickers.set(clock, byInterval);
  }
  let ticker = byInterval.get(intervalMs);
  if (!ticker) {
    const fresh = clock.now();
    const created: Ticker = { now: fresh.getTime() === seed.getTime() ? seed : fresh, listeners: new Set(), timer: null };
    created.timer = setInterval(() => tick(clock, created), intervalMs);
    byInterval.set(intervalMs, created);
    ticker = created;
  }
  const joined = ticker;
  joined.listeners.add(listener);
  return () => {
    joined.listeners.delete(listener);
    if (joined.listeners.size > 0) return;
    if (joined.timer !== null) clearInterval(joined.timer);
    byInterval.delete(intervalMs);
  };
}

const noop = () => undefined;

interface NowState {
  clock: AppClock;
  intervalMs: number;
  now: Date;
}

/**
 * 随时间刷新的「现在」:每 intervalMs(默认 60 秒)更新一次,值取自 clock.now()。
 * 同一时钟、同一间隔的所有调用共用一个计时器,每次刷新拿到同一个 Date;两次刷新之间引用不变,可放心进 effect 依赖。
 * 新挂载的调用拿到的是该组最近一次刷新的值(最多旧一个间隔),不是新取的 clock.now();需要更精确时用更短的间隔。
 * 计时器只在浏览器订阅时创建;首帧在服务端与客户端各取一次 clock.now(),
 * 所以把它渲染成文本(时分、相对时间)的节点要加 suppressHydrationWarning。
 */
export function useNow(intervalMs = 60_000): Date {
  const clock = useAppClock();
  const [state, setState] = useState<NowState>(() => ({ clock, intervalMs, now: clock.now() }));
  // 时钟换了(如 Provider 切换演示日期)或间隔变了立刻重取,不等下个间隔。
  if (state.clock !== clock || state.intervalMs !== intervalMs) setState({ clock, intervalMs, now: clock.now() });
  const seed = state.now;
  const subscribe = useCallback(
    (listener: () => void) => (hasTimer(intervalMs) ? joinTicker(clock, intervalMs, seed, listener) : noop),
    [clock, intervalMs, seed],
  );
  const getSnapshot = () => findTicker(clock, intervalMs)?.now ?? seed;
  return useSyncExternalStore(subscribe, getSnapshot, () => seed);
}

/** 同 useNow,返回毫秒时间戳;共用同一个计时器,不额外起定时器。 */
export function useNowMs(intervalMs = 60_000): number {
  return useNow(intervalMs).getTime();
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { EnterpriseIdentityLabels } from "../identity-label";
import { createRecheckThrottle, createShellLoadOrder, scheduleWhenIdle, type RecheckThrottle, type ShellLoadKind, type ShellLoadTicket } from "./load-order";
import { withSettledSession } from "./reconcile";
import { identityValidationFresh } from "./session-rules";
import type { EnterpriseShellIdentityLoad, EnterpriseShellIdentityLoadContext, EnterpriseShellSessionIdentity } from "./types";

export interface IdentityLoaderParams<I extends EnterpriseShellSessionIdentity, U> {
  locale: string;
  pathname: string;
  fallbackName: string;
  identityLabels: EnterpriseIdentityLabels;
  refreshTick: number;
  load: (context: EnterpriseShellIdentityLoadContext<U>) => Promise<EnterpriseShellIdentityLoad<I>>;
  takePrefetchedUser?: () => U | null;
  /** 屏幕上已有可读快照(没有就是骨架屏,不必让路)。 */
  hasSnapshot: () => boolean;
  beforeLoad?: () => void;
  applyIdentity: (fresh: I, sessionSettled?: boolean) => void;
  /** `/auth/session` 已落定(地址、失败、超时都算);`accountId` 是这一轮 `/auth/me` 答复的账号。 */
  onSessionSettled: (accountId: string) => void;
  /** `/auth/session` 的 Promise 被拒绝(适配器本应 resolve 缺省值,这是兜底):放开等待,但不把缺省偏好当作已确认。 */
  onSessionUnreachable: (accountId: string) => void;
  /** `/auth/me` 失败。 */
  onFailure: (cause: unknown) => void;
  /** 最近一次显式刷新已结束(落地或失败)。 */
  onRefreshSettled: () => void;
  recheckIntervalMs: number;
  recheckOnFocus: boolean;
  idleTimeoutMs: number;
  authInvalidatedEvent?: string;
  /** 服务端预取身份被确认的时刻;没有为 null。 */
  initialValidatedAt: number | null;
  /** 服务端确认的有效期:期内首屏不重取,复查推到期满之后。 */
  revalidateAfterMs: number;
  /** 会话纪元(见 `ShellIdentityStore.epoch`):加载发起后纪元变了(登出、凭据失效)就不再落地。 */
  sessionEpoch: () => number;
  /** 首屏跳过 `/auth/me` 时单独补齐 `/auth/session`;不给则空闲时补一次完整加载。 */
  settleSessionOnly?: () => void;
}

interface LoadGuard extends ShellLoadTicket {
  /** 仍挂载在同一语言上,且会话纪元未变。 */
  alive(): boolean;
  settle(): void;
}

/** 发一次身份加载;卸载 / 换语言后不再落地,被更新的加载盖过时不写身份。 */
function startLoad<I extends EnterpriseShellSessionIdentity, U>(params: IdentityLoaderParams<I, U>, guard: LoadGuard): void {
  const { fallbackName, identityLabels, applyIdentity, onSessionSettled, onSessionUnreachable, onFailure, takePrefetchedUser, load, beforeLoad } = params;
  beforeLoad?.();
  load({ fallbackName, identityLabels, prefetched: takePrefetchedUser?.() ?? null })
    .then(({ identity, session }) => {
      if (!guard.alive()) { guard.settle(); return; }
      if (guard.fresh()) { guard.apply(); applyIdentity(identity); }
      guard.settle();
      void session.then((settled) => {
        if (!guard.alive() || !guard.fresh()) return;
        onSessionSettled(identity.accountId);
        // 权威答复,null 也算:取消配置的申请地址不能在每次同标签重载时被快照再送回来;两份偏好同理。
        applyIdentity(withSettledSession(identity, settled), true);
      }, () => {
        if (guard.alive() && guard.fresh()) onSessionUnreachable(identity.accountId);
      });
    })
    .catch((cause: unknown) => {
      if (!guard.alive()) { guard.settle(); return; }
      const fresh = guard.fresh();
      guard.settle();
      if (fresh) onFailure(cause);
    });
}

/**
 * 服务端刚确认过的身份:首屏不打 `/auth/me`。能单取 `/auth/session` 时只补它,复查推到有效期满之后
 * (回到窗口按同一有效期判定);不能单取时在空闲时补一次完整加载 —— 引导页要的申请地址不能一直悬着。
 */
function deferInitialLoad<I extends EnterpriseShellSessionIdentity, U>(params: IdentityLoaderParams<I, U>, throttle: RecheckThrottle, startRoutine: () => void): (() => void) | undefined {
  if (!params.settleSessionOnly) return scheduleWhenIdle(startRoutine, params.idleTimeoutMs);
  throttle.defer((params.initialValidatedAt ?? 0) + params.revalidateAfterMs);
  params.settleSessionOnly();
  return undefined;
}

/** 窗口回到前台且已过复查间隔时立即复查;平台层 401 之后清零节流。 */
function useRecheckTriggers(start: (kind: ShellLoadKind) => void, throttle: RecheckThrottle, enabled: boolean, invalidatedEvent: string | undefined): void {
  useEffect(() => {
    const onReturn = () => {
      if (document.visibilityState === "hidden" || !throttle.due()) return;
      start("routine");
    };
    const onInvalidated = () => throttle.reset();
    if (enabled) {
      window.addEventListener("focus", onReturn);
      document.addEventListener("visibilitychange", onReturn);
    }
    if (invalidatedEvent) window.addEventListener(invalidatedEvent, onInvalidated);
    return () => {
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
      if (invalidatedEvent) window.removeEventListener(invalidatedEvent, onInvalidated);
    };
  }, [start, throttle, enabled, invalidatedEvent]);
}

/**
 * 导航后的例行复查:没有快照就立即加载;有快照且节流到期才排一次空闲加载,且已有排队的不再重排 ——
 * 路由频繁切换时不反复取消 / 新建空闲定时器。
 */
function useNavigationRecheck<I extends EnterpriseShellSessionIdentity, U>({ pathname, locale, refreshTick, start, throttle, idleTimeoutMs, latest }: {
  pathname: string;
  /** 与 `pathname` 同一提交里变了语言 / 显式刷新时,主 effect 已经发起加载,这里不再重复。 */
  locale: string;
  refreshTick: number;
  start: (kind: ShellLoadKind) => void;
  throttle: RecheckThrottle;
  idleTimeoutMs: number;
  latest: { current: IdentityLoaderParams<I, U> };
}): void {
  const lastPath = useRef(pathname);
  const lastLoad = useRef({ locale, refreshTick });
  const queued = useRef<(() => void) | null>(null);
  useEffect(() => {
    const startedByMainEffect = lastLoad.current.locale !== locale || lastLoad.current.refreshTick !== refreshTick;
    lastLoad.current = { locale, refreshTick };
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    const current = latest.current;
    if (!current.hasSnapshot()) { if (!startedByMainEffect) start("routine"); return; }
    if (queued.current || !throttle.due()) return;
    const queuedEpoch = current.sessionEpoch();
    queued.current = scheduleWhenIdle(() => {
      queued.current = null;
      if (latest.current.sessionEpoch() === queuedEpoch && throttle.due()) start("routine");
    }, idleTimeoutMs);
  }, [pathname, locale, refreshTick, start, throttle, idleTimeoutMs, latest]);
  useEffect(() => () => { queued.current?.(); queued.current = null; }, []);
}

/**
 * 身份加载:`/auth/me` 与 `/auth/session` 同时出发,只等前者。
 *
 * 显式刷新与没有可读快照的画面(冷启动、换到没有快照的语言)立即加载;有快照的首屏与导航后的例行复查推到空闲时段
 * (后者另按间隔节流),先让页面的数据请求出发。排进空闲的加载在出发前会话纪元变了(踢出、登出、凭据失效)就不再出发。
 * 答复只在同一语言上仍挂载时落地 —— 导航不丢弃在途复查;后发先至按 `ShellLoadOrder` 排序,
 * `onRefreshSettled` 只在最近一次显式刷新结束时触发。
 */
export function useIdentityLoader<I extends EnterpriseShellSessionIdentity, U>(params: IdentityLoaderParams<I, U>): { recheck: () => void } {
  const latest = useRef(params);
  useEffect(() => { latest.current = params; });
  const { locale, pathname, refreshTick, recheckIntervalMs, recheckOnFocus, idleTimeoutMs, authInvalidatedEvent } = params;
  const [throttle] = useState(() => createRecheckThrottle(recheckIntervalMs));
  const [order] = useState(createShellLoadOrder);
  // 用挂载标记而不是每个 effect 自己的 alive:StrictMode 的挂载 → 卸载 → 挂载不能丢掉第一次加载。
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const start = useCallback((kind: ShellLoadKind) => {
    throttle.mark();
    const ticket = order.issue(kind);
    const startedLocale = latest.current.locale;
    const startedEpoch = latest.current.sessionEpoch();
    const alive = () => mounted.current && latest.current.locale === startedLocale && latest.current.sessionEpoch() === startedEpoch;
    startLoad(latest.current, {
      ...ticket,
      alive,
      fresh: () => alive() && ticket.fresh(),
      settle: () => { if (ticket.isLatestRefresh()) latest.current.onRefreshSettled(); },
    });
  }, [order, throttle]);
  const startedRef = useRef(false);
  const tickRef = useRef(refreshTick);
  useEffect(() => {
    const first = !startedRef.current;
    const explicit = !first && tickRef.current !== refreshTick;
    startedRef.current = true;
    tickRef.current = refreshTick;
    const current = latest.current;
    // 排队时的会话纪元:空闲回调到点前已踢出 / 登出 / 失效,就不再拿旧会话去打 `/auth/me`;
    // 期间回到窗口等已复查过(节流未到期)也不再重复发。
    const queuedEpoch = current.sessionEpoch();
    const startQueued = () => { if (latest.current.sessionEpoch() === queuedEpoch && throttle.due()) start("routine"); };
    if (first && identityValidationFresh(current.initialValidatedAt, current.revalidateAfterMs)) return deferInitialLoad(current, throttle, startQueued);
    if (explicit || !current.hasSnapshot()) { start(explicit ? "refresh" : "routine"); return undefined; }
    // 首屏有快照:不看节流(从未加载过),只是让到空闲。
    if (!first && !throttle.due()) return undefined;
    return scheduleWhenIdle(startQueued, idleTimeoutMs);
  }, [locale, refreshTick, start, throttle, idleTimeoutMs]);
  useNavigationRecheck({ pathname, locale, refreshTick, start, throttle, idleTimeoutMs, latest });
  useRecheckTriggers(start, throttle, recheckOnFocus, authInvalidatedEvent);
  const recheck = useCallback(() => start("routine"), [start]);
  return { recheck };
}

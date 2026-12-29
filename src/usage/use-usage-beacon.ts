"use client";

/**
 * `useUsageBeacon`:在外壳旁挂一次,按已提交的路由记录页面前台停留时长(运营数据)。
 * 逻辑全在 `createUsageTracker`,这里只管生命周期:SSR 无副作用,卸载摘监听,StrictMode 双挂载安全。
 */
import { useEffect, useLayoutEffect, useRef } from "react";

import { normalizeUsagePath } from "./normalize-path";
import { createUsageTracker, type UsageTracker } from "./tracker";

export interface UsageBeaconOptions {
  /** 已提交的路由(宿主传 `usePathname()`;不要传导航意图) */
  pathKey: string;
  /** 缺省 `/api/v1/usage/page-views` */
  endpoint?: string;
  /** bearer 令牌;返回 null = 未登录,暂停采集且不保留已累计的数据 */
  token: () => string | null;
  /** 宿主自定义路径模板化;缺省 `normalizeUsagePath`;返回 null 表示这一页不计 */
  normalizePath?: (pathname: string) => string | null;
  /** 缺省 true */
  enabled?: boolean;
  locale?: string;
  /** 前台时重发当前浏览的间隔,缺省 60_000 */
  heartbeatMs?: number;
  /** 可见时长不足该值的浏览不上报,缺省 1_000 */
  minVisibleMs?: number;
}

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** 页面级前台停留采集。一个应用只挂一次(放在外壳组件里)。 */
export function useUsageBeacon(options: UsageBeaconOptions): void {
  const { pathKey, endpoint, enabled = true, heartbeatMs, minVisibleMs } = options;
  const latest = useRef(options);
  const trackerRef = useRef<UsageTracker | null>(null);

  useIsomorphicLayoutEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    if (!enabled || typeof window === "undefined" || typeof document === "undefined") return undefined;
    const tracker = createUsageTracker({
      token: () => latest.current.token(),
      normalizePath: (pathname) => (latest.current.normalizePath ?? normalizeUsagePath)(pathname),
      locale: () => latest.current.locale,
      ...(endpoint ? { endpoint } : {}),
      ...(heartbeatMs !== undefined ? { heartbeatMs } : {}),
      ...(minVisibleMs !== undefined ? { minVisibleMs } : {}),
    });
    trackerRef.current = tracker;
    tracker.start();
    tracker.navigate(latest.current.pathKey);
    return () => {
      trackerRef.current = null;
      tracker.stop();
    };
  }, [enabled, endpoint, heartbeatMs, minVisibleMs]);

  useEffect(() => {
    trackerRef.current?.navigate(pathKey);
  }, [pathKey]);
}

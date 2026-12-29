"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type GeolocationPhase = "idle" | "locating" | "refining" | "done" | "failed";
export type GeolocationFailure = "denied" | "timeout" | "unavailable";

export interface GeolocationFix {
  latitude: number;
  longitude: number;
  /** 水平精度(米),已取整。 */
  accuracyM: number;
  /** 采样时间(ISO);浏览器没给有效时间戳时取当前时间。 */
  capturedAt: string;
}

export interface UseGeolocationOptions {
  /** 粗定位参数,默认 `{ enableHighAccuracy: false, timeout: 5000, maximumAge: 60000 }`(快、可用缓存)。 */
  coarse?: PositionOptions;
  /** 精定位参数,默认 `{ enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }`。 */
  precise?: PositionOptions;
  /** 是否在粗定位后再做精定位,默认 true;false 时只做粗定位一次。 */
  refine?: boolean;
}

export interface GeolocationModel {
  phase: GeolocationPhase;
  location: GeolocationFix | null;
  failure: GeolocationFailure | null;
  locate: () => void;
  reset: () => void;
}

const FAST: PositionOptions = { enableHighAccuracy: false, timeout: 5000, maximumAge: 60000 };
const PRECISE: PositionOptions = { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 };

interface GeoState {
  phase: GeolocationPhase;
  location: GeolocationFix | null;
  failure: GeolocationFailure | null;
}

const IDLE: GeoState = { phase: "idle", location: null, failure: null };
const LOCATING: GeoState = { phase: "locating", location: null, failure: null };

/** W3C `GeolocationPositionError.code`:1 拒绝授权 → denied,3 超时 → timeout,其余(2 位置不可得等)→ unavailable。 */
export function geolocationFailureOf(code: number): GeolocationFailure {
  if (code === 1) return "denied";
  if (code === 3) return "timeout";
  return "unavailable";
}

function fixOf(position: GeolocationPosition): GeolocationFix {
  const stamp = Number.isFinite(position.timestamp) && position.timestamp > 0 ? position.timestamp : Date.now();
  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracyM: Math.round(position.coords.accuracy),
    capturedAt: new Date(stamp).toISOString(),
  };
}

function failedState(code: number): GeoState {
  return { phase: "failed", location: null, failure: geolocationFailureOf(code) };
}

/** 浏览器 / WebView 偶尔两个回调都不调(权限弹窗没人处理):总时限 = 两段超时之和 + 余量,到点按已有结果收尾。 */
const WATCHDOG_GRACE_MS = 2000;
/** `setTimeout` 上限(超出会立即触发);`timeout: Infinity` 时取它。 */
const MAX_TIMER_MS = 2_147_483_647;

function overallBudgetMs(coarse: PositionOptions, precise: PositionOptions, refine: boolean): number {
  const coarseMs = coarse.timeout ?? FAST.timeout ?? 0;
  const preciseMs = precise.timeout ?? PRECISE.timeout ?? 0;
  return Math.min(coarseMs + (refine ? preciseMs : 0) + WATCHDOG_GRACE_MS, MAX_TIMER_MS);
}

/** 精定位只有更准(精度米数更小)才替换粗定位结果。 */
function betterFix(coarse: GeolocationFix, precise: GeolocationFix): GeolocationFix {
  return precise.accuracyM < coarse.accuracyM ? precise : coarse;
}

/**
 * 浏览器定位:先粗定位(快,可用缓存)出结果,再精定位(GPS)只在更准时替换。
 * 粗定位超时时直接试精定位(室内 / 钉钉 WebView 常见);拒绝授权 / 位置不可得不再重试。
 * 两个回调都不返回时(WebView 权限弹窗无人处理),超过总时限(两段超时之和 + 2 秒)先收尾显示:已有粗定位结果则 `done`,否则 `failed` / `timeout`;
 * 之后用户才点「允许」时,迟到的结果仍会落地(总时限只防界面卡在 `locating`,不作废回调)。
 * `locate()` 重新发起,`reset()` / 卸载 / 再次 `locate()` 会丢弃在途回调。
 * 不依赖地图 SDK 与宿主桥接(不调用钉钉 `dd.device.geolocation`);失败原因到文案由宿主映射。
 */
export function useGeolocation(options: UseGeolocationOptions = {}): GeolocationModel {
  const [state, setState] = useState<GeoState>(IDLE);
  const generation = useRef(0);
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const watchdog = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancel = useCallback(() => {
    generation.current += 1;
    if (watchdog.current !== null) clearTimeout(watchdog.current);
    watchdog.current = null;
  }, []);
  useEffect(() => cancel, [cancel]);

  const locate = useCallback(() => {
    cancel();
    const mine = generation.current;
    const geo = typeof navigator === "undefined" ? undefined : navigator.geolocation;
    if (!geo) {
      setState(failedState(2));
      return;
    }
    const live = () => generation.current === mine;
    const { coarse = FAST, precise = PRECISE, refine = true } = latest.current;
    let first: GeolocationFix | null = null;
    /** 终态:丢弃之后迟到的回调并撤掉总时限。 */
    const finish = (next: GeoState) => {
      if (!live()) return;
      cancel();
      setState(next);
    };
    const refineFrom = (fix: GeolocationFix) => {
      first = fix;
      setState({ phase: "refining", location: fix, failure: null });
      geo.getCurrentPosition(
        (position) => finish({ phase: "done", location: betterFix(fix, fixOf(position)), failure: null }),
        () => finish({ phase: "done", location: fix, failure: null }),
        precise,
      );
    };
    const fallbackToPrecise = () => {
      geo.getCurrentPosition(
        (position) => finish({ phase: "done", location: fixOf(position), failure: null }),
        (error) => finish(failedState(error.code)),
        precise,
      );
    };
    setState(LOCATING);
    // 总时限只改显示态,不作废回调:权限弹窗里用户慢慢点「允许」,迟到的成功结果仍然落地。
    watchdog.current = setTimeout(() => {
      if (live()) setState(first ? { phase: "done", location: first, failure: null } : failedState(3));
    }, overallBudgetMs(coarse, precise, refine));
    geo.getCurrentPosition(
      (position) => {
        if (!live()) return;
        const fix = fixOf(position);
        if (refine) refineFrom(fix);
        else finish({ phase: "done", location: fix, failure: null });
      },
      (error) => {
        if (!live()) return;
        if (refine && geolocationFailureOf(error.code) === "timeout") fallbackToPrecise();
        else finish(failedState(error.code));
      },
      coarse,
    );
  }, [cancel]);

  const reset = useCallback(() => {
    cancel();
    setState(IDLE);
  }, [cancel]);

  return { phase: state.phase, location: state.location, failure: state.failure, locate, reset };
}

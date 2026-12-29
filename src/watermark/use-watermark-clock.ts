"use client";

/**
 * 水印时钟:按服务端时间走、每个整分跳一次。
 *
 * - 偏差 = `session.serverTime` − 收到会话时的本机时间;没有会话时偏差为 0。
 * - 每到服务端时间的整分(再留 `WATERMARK_REFRESH_DELAY_MS` 余量)更新一次 `now`(明水印的日期时间行随之重画),
 *   并调用 `onNeedSession`:服务端载荷按「当前分钟」算,整分之后再取才拿得到新一分钟的数字;
 *   宿主传入新 `session` 后编码底纹随之重建。
 * - `enabled` 为 false(两种水印都关)时不起定时器。
 */
import { useEffect, useRef, useState, type RefObject } from "react";

const MINUTE_MS = 60_000;
/** 整分之后再等多久才刷新(吸收偏差估计误差,保证服务端已进入新的一分钟)。 */
export const WATERMARK_REFRESH_DELAY_MS = 1_000;

/** 标签页恢复时 visibilitychange 与 focus 接连触发:这段时间内只重取一次会话。 */
const RESYNC_COALESCE_MS = 1_000;

/** 页面重新可见 / 获得焦点时调 `tick`;紧挨着的两次事件合并为一次。 */
function coalescedResync(tick: () => void): () => void {
  let last = Number.NEGATIVE_INFINITY;
  return () => {
    if (document.visibilityState !== "visible") return;
    const at = Date.now();
    if (at - last < RESYNC_COALESCE_MS) return;
    last = at;
    tick();
  };
}

/** 服务端时间 `serverTime`(ISO)相对本机时钟的偏差(毫秒);没有或解析失败为 0。 */
export function clockOffsetMs(serverTime: string | null | undefined, receivedAt: number): number {
  if (!serverTime) return 0;
  const server = Date.parse(serverTime);
  return Number.isFinite(server) ? server - receivedAt : 0;
}

/** 从服务端时刻 `serverNow` 到下一次刷新的毫秒数。 */
export function msUntilRefresh(serverNow: number): number {
  const intoMinute = ((serverNow % MINUTE_MS) + MINUTE_MS) % MINUTE_MS;
  return MINUTE_MS - intoMinute + WATERMARK_REFRESH_DELAY_MS;
}

/** 记下每个 `serverTime` 首次到达时的本机时刻(偏差按到达时算,不按 effect 重跑时算)。 */
function useReceivedAt(serverTime: string | null | undefined): number {
  const ref = useRef<{ serverTime: string | null | undefined; at: number } | null>(null);
  if (ref.current === null || ref.current.serverTime !== serverTime) ref.current = { serverTime, at: Date.now() };
  return ref.current.at;
}

/**
 * 由关转开、或开着时变得缺载荷:手里的会话可能已旧 / 是隐水印关着时取的,立即重取一次。
 * 首次挂载不算边沿(宿主刚取过);两个边沿同时到达只取一次。
 */
function useSessionEdges(enabled: boolean, needsPayload: boolean, needRef: RefObject<(() => void) | undefined>): void {
  const prev = useRef({ enabled, needsPayload });
  useEffect(() => {
    const was = prev.current;
    if ((enabled && !was.enabled) || (needsPayload && !was.needsPayload)) needRef.current?.();
    prev.current = { enabled, needsPayload };
  }, [enabled, needsPayload, needRef]);
}

/**
 * 服务端校正后的当前时刻(毫秒),每个整分更新一次。
 * - `serverTime` 变化(新会话到达)时按到达时刻重算偏差并立即刷新。
 * - `enabled` 由关转开时立即调 `onNeedSession`(手里的会话可能已旧)。
 * - 开着时 `needsPayload`(要挂隐水印却没有载荷数字)由假转真同样立即调一次:如明水印开着时再打开隐水印,
 *   手里的会话是隐水印关着时取的(`payloadDigits: null`)。每个边沿只调一次,服务端仍给 null 不会反复重取。
 * - 页面重新可见 / 窗口重新获得焦点(睡眠唤醒、后台标签页回来)时立即重算、重取会话并重排定时器;
 *   两个事件接连到达(1 秒内)只算一次。
 */
export function useWatermarkClock(
  serverTime: string | null | undefined,
  enabled: boolean,
  onNeedSession?: () => void,
  needsPayload = false,
): number {
  const [now, setNow] = useState(() => Date.now());
  const needRef = useRef(onNeedSession);
  useEffect(() => {
    needRef.current = onNeedSession;
  }, [onNeedSession]);
  const receivedAt = useReceivedAt(serverTime);
  useEffect(() => {
    if (!enabled) return;
    const offset = clockOffsetMs(serverTime, receivedAt);
    const serverNow = () => Date.now() + offset;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = (needSession: boolean) => {
      clearTimeout(timer);
      setNow(serverNow());
      if (needSession) needRef.current?.();
      timer = setTimeout(() => tick(true), msUntilRefresh(serverNow()));
    };
    timer = setTimeout(() => tick(false), 0);
    const resync = coalescedResync(() => tick(true));
    document.addEventListener("visibilitychange", resync);
    window.addEventListener("focus", resync);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", resync);
      window.removeEventListener("focus", resync);
    };
  }, [enabled, serverTime, receivedAt]);
  useSessionEdges(enabled, enabled && needsPayload, needRef);
  return now;
}

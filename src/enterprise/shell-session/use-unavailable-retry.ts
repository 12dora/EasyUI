"use client";

import { useEffect, useRef } from "react";
import type { ShellUnavailableMark } from "./use-load-failure";

/**
 * 冷启动不可达时的自动重试间隔,毫秒:第 n 次失败后等第 n 档,用完停在最后一档。
 * 例行复查的节流(`recheckIntervalMs`,缺省 60 秒)在失败那一刻已经记过,不导航、不切走标签页时它不会再触发,
 * 所以整页在场期间由这里另起退避定时器。
 */
export const SHELL_UNAVAILABLE_RETRY_DELAYS_MS: readonly number[] = [5_000, 10_000, 20_000, 40_000, 60_000];

/**
 * 整页在场(`active`)期间:网络恢复(`window` 的 `online`)立即重试;另按退避档位定时重试,每次新的失败
 * (新的记录)排下一档。成功、被踢出、换语言(记录作废或不再算数)或卸载即停,档位回到第一档。
 * StrictMode 的重复 effect 不重复计档:同一条记录只计一次。
 */
export function useUnavailableAutoRetry(mark: ShellUnavailableMark | null, active: boolean, retry: () => void): void {
  const attempt = useRef(0);
  const counted = useRef<ShellUnavailableMark | null>(null);
  useEffect(() => {
    if (!active || !mark) {
      attempt.current = 0;
      counted.current = null;
      return undefined;
    }
    if (counted.current !== mark) {
      counted.current = mark;
      attempt.current += 1;
    }
    const delays = SHELL_UNAVAILABLE_RETRY_DELAYS_MS;
    const delay = delays[Math.min(attempt.current, delays.length) - 1] ?? delays[delays.length - 1];
    const timer = window.setTimeout(retry, delay);
    window.addEventListener("online", retry);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", retry);
    };
  }, [mark, active, retry]);
}

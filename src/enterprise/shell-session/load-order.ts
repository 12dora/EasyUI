/**
 * 身份加载的节流、先后顺序与空闲调度。纯逻辑(空闲调度只碰 window 计时器),不依赖 React。
 */

/** 例行复查的缺省最小间隔。 */
export const SHELL_IDENTITY_RECHECK_INTERVAL_MS = 60_000;
/** 空闲调度的缺省最晚期限。 */
export const SHELL_IDLE_TIMEOUT_MS = 1200;

export interface RecheckThrottle {
  /** 距上一次复查已超过间隔(或从未复查 / 刚被清零)。 */
  due(): boolean;
  /** 记下「刚复查过」。 */
  mark(): void;
  /** 清零:下一次 `due()` 必为真(任一 401 之后)。 */
  reset(): void;
  /** 在 `until`(epoch 毫秒)之前都不到期,如服务端刚确认过的身份;不会提前已有的到期时刻。 */
  defer(until: number): void;
}

/**
 * 复查只为发现「权限变了 / 会话没了」,不必每次导航都打:高延迟链路上每点一次侧栏多两次往返。
 * `intervalMs` 为 0 时每次都到期(等同不节流)。
 */
export function createRecheckThrottle(intervalMs: number = SHELL_IDENTITY_RECHECK_INTERVAL_MS, now: () => number = () => Date.now()): RecheckThrottle {
  let dueAt: number | null = null;
  return {
    due: () => dueAt === null || now() >= dueAt,
    mark: () => { dueAt = now() + intervalMs; },
    reset: () => { dueAt = null; },
    defer: (until) => { dueAt = Math.max(dueAt ?? until, until); },
  };
}

export type ShellLoadKind = "routine" | "refresh";

/** 一次加载在「后发先至」次序里的位置。 */
export interface ShellLoadTicket {
  /** 未被更新的加载盖过:可以写身份。 */
  fresh(): boolean;
  /** 记下本次加载的身份已落地。 */
  apply(): void;
  /** 本次加载是不是当前最新的那次显式刷新(只有它结束才让 `refreshIdentity()` 落定)。 */
  isLatestRefresh(): boolean;
}

export interface ShellLoadOrder {
  issue(kind: ShellLoadKind): ShellLoadTicket;
}

/**
 * 导航不会取消在途复查,于是较旧的一次(回到窗口触发的例行复查)可能晚于较新的一次(引导页的显式刷新)落地。
 * 只有不旧于已落地的任何一次、且不旧于最近一次显式刷新的加载,才可以写身份。
 */
export function createShellLoadOrder(): ShellLoadOrder {
  const order = { issued: 0, applied: 0, refresh: 0 };
  return {
    issue(kind) {
      const seq = (order.issued += 1);
      if (kind === "refresh") order.refresh = seq;
      return {
        fresh: () => seq >= order.applied && seq >= order.refresh,
        apply: () => { order.applied = Math.max(order.applied, seq); },
        isLatestRefresh: () => kind === "refresh" && seq === order.refresh,
      };
    },
  };
}

/**
 * 把「晚一点也行」的工作推到浏览器空闲(没有 `requestIdleCallback` 的 Safari 用定时器兜底到期限)。
 * 导航后的身份复查、通知首拉都属于这类:不影响当前帧,却会和页面第一批数据请求抢后端与连接池。返回取消函数。
 */
export function scheduleWhenIdle(run: () => void, timeoutMs: number = SHELL_IDLE_TIMEOUT_MS): () => void {
  const idle = typeof window.requestIdleCallback === "function" ? window.requestIdleCallback.bind(window) : null;
  if (!idle) {
    const timer = window.setTimeout(run, timeoutMs);
    return () => window.clearTimeout(timer);
  }
  const handle = idle(run, { timeout: timeoutMs });
  return () => window.cancelIdleCallback?.(handle);
}

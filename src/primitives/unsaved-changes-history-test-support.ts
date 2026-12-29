import { HISTORY_GUARD_LEAVE_TIMEOUT_MS, HISTORY_GUARD_RELEASE_MS } from "./unsaved-changes-history";

const SLACK_MS = 60;

/**
 * 测试收尾:等后退守卫「延迟释放 → 清理回退 → 吞一次 popstate 的超时」整条计时链在 window 还在时走完。
 * 卸载脏 Provider 后守卫会再排两段计时(释放、清理超时);测试环境先于它们拆掉 window,
 * 回调里的 `window.history` / `removeEventListener` 就会抛 ReferenceError。用在挂过脏 Provider 且没关 historyGuard 的套件的 afterAll。
 */
export function drainHistoryGuard(): Promise<void> {
  const total = HISTORY_GUARD_RELEASE_MS + HISTORY_GUARD_LEAVE_TIMEOUT_MS + SLACK_MS;
  return new Promise((resolve) => setTimeout(resolve, total));
}

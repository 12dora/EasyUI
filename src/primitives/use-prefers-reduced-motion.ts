"use client";

import { useMediaQuery } from "./media-query-store";

/**
 * `prefers-reduced-motion: reduce` 的订阅钩子(数字滚动 / 迷你折线 / 统计网格共用)。
 *
 * 不直接用 motion/react 的 `useReducedMotion()`:它在进程里只读一次媒体查询并全局缓存,
 * 系统设置中途切换、以及行为测试里逐例切换 reduced-motion 都跟不上。这里复用 `useMediaQuery`
 * 的共享订阅:服务端快照恒为 false(水合时与 SSR 输出一致),之后跟随媒体查询的 change 事件实时更新。
 */
const QUERY = "(prefers-reduced-motion: reduce)";

export function usePrefersReducedMotion(): boolean {
  return useMediaQuery(QUERY);
}

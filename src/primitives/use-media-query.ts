"use client";

/**
 * 视口断点订阅 —— 组件按媒体查询分叉渲染时用它,而不是各自 `useEffect` + `useState`。
 *
 * 用 `useSyncExternalStore`:订阅的是浏览器的 `MediaQueryList`,React 自己负责在并发渲染
 * 里取一致的快照,不会出现"先按桌面渲染一帧、effect 跑完再跳成手机"的双次布局。
 *
 * **服务端快照固定为 `false`**。服务器上没有视口,任何猜测都会让 hydration 前后不一致
 * (React 会把整棵子树丢掉重渲染)。所以 SSR 与首帧一律走"非手机"分支,真正的手机在
 * hydration 之后的第一次订阅里立刻切过去 —— 这是刻意的取舍:宁可手机上多一帧桌面版式,
 * 也不要一个会在服务端渲染出错误结果的 hook。
 *
 * 没有 `window` / `matchMedia`(SSR、老环境、被裁剪的测试 DOM)时同样返回 `false`,
 * 并且订阅退化成空操作,不抛错。
 */

import { BREAKPOINTS_REM, belowWidthQuery, minWidthQuery } from "../breakpoints";
import { useMediaQuery } from "./media-query-store";
import { useSimulatedPhone, useSimulatedViewportWidth } from "./simulated-viewport";

/**
 * 手机断点:恰好是 Tailwind v4 `md`(`width >= 48rem`,数值取自 `breakpoints.ts`)的补集。必须写 rem 而不是 px:
 * 媒体查询里的 rem 按浏览器默认字号算,用户把默认字号调到 20px 时 md 从 960px 才开始,
 * 写死 768px 会留出一段「侧栏已隐藏、却又不算手机」的空档。用 `not all and (min-width)` 取精确补集、
 * 不留小数像素缝;用 Level 3 语法而非范围写法 `(width < …)`,使 JS 与 CSS 共用同一条、各引擎都能解析的查询字符串。
 * 这不代表老 WebView 可用:完整布局仍以 Tailwind v4 浏览器支持为下限(Chrome 111 / Safari 16.4 / Firefox 128)。
 */
export const PHONE_MEDIA_QUERY = belowWidthQuery(BREAKPOINTS_REM.viewport.md);
/** PHONE_MEDIA_QUERY 的补集(= Tailwind `md:`);两者都从 `BREAKPOINTS_REM.viewport.md` 推导。 */
export const DESKTOP_MEDIA_QUERY = minWidthQuery(BREAKPOINTS_REM.viewport.md);

export { useMediaQuery };

/**
 * 手机视口(< 48rem,默认字号下即 < 768px)。表格切卡片、壳层收起侧栏都以它为准。
 * 处在 `SimulatedViewportProvider` 里时按模拟宽度判定(预览「手机宽度」时浮层也是手机),否则读真实视口。
 */
export function useIsPhone(): boolean {
  const real = useMediaQuery(PHONE_MEDIA_QUERY);
  const simulated = useSimulatedViewportWidth() !== null;
  const simulatedPhone = useSimulatedPhone();
  return simulated ? simulatedPhone : real;
}

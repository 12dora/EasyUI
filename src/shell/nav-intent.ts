"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * EasyUI shell —— 导航意图(nav intent)。
 *
 * App Router 里 `usePathname()` 只在导航 **提交** 之后才翻页:布局 force-dynamic、
 * 没有 route 级 loading.tsx,远端访问时点击到内容切换之间有 300~1500ms,侧栏的选中标记
 * 就"跟不上手指"。这个钩子把用户刚刚选中的目标路径记下来,让侧栏在路由提交之前就能把它
 * 画成选中态;真实路由落地后自动让位给 `pathname`。导航卡住(超时仍未落地)时缺省整页跳转到
 * 目标 href 兜底,宿主可改成只清掉标记(`stuckFallback: "clear"`)。
 *
 * 纯逻辑、与路由库无关(EasyUI 不引 next/*):宿主把自己的 `usePathname()` 传进来。
 */

/** 意图的缺省超时:软导航这么久还没落地就视为卡住,按 `stuckFallback` 兜底。 */
export const NAV_INTENT_TIMEOUT_MS = 8000;

/**
 * 卡住时的兜底:
 * - `"fullLoad"`(缺省):`assign(href)` 整页跳转到意图的完整 href(带 query / hash),加载期间意图保持 pending;
 *   目标已经是当前地址(路径 + query 相同)则不重载,只清意图;
 * - `"clear"`:只清掉意图,标记弹回真实 `pathname`(打印页、全屏作答页等不允许整页跳走的环境)。
 *
 * 没有 `window`(SSR)时一律按 `"clear"`。
 */
export type NavIntentStuckFallback = "fullLoad" | "clear";

export interface NavIntentOptions {
  /** 超时毫秒数,缺省 `NAV_INTENT_TIMEOUT_MS`;`<= 0` 关闭定时器(既不跳转也不自动清除,仅测试用)。 */
  timeoutMs?: number;
  /** 卡住时怎么办,缺省 `"fullLoad"`。 */
  stuckFallback?: NavIntentStuckFallback;
  /** 整页跳转的实现,缺省 `window.location.assign`;测试或自定义加载页时注入。 */
  assign?: (href: string) => void;
}

export interface NavIntent {
  /** 用来算 `active` 的路径:有意图未落地时是意图路径,否则就是真实 `pathname`。 */
  path: string;
  /**
   * 从 `onIntent(href)` 起,到 `pathname` 发生任何变化(或卡住兜底触发)为止为真。
   * 点当前页不产生 pending,并撤销尚未落地的旧意图(以最后一次点击为准)。
   */
  pending: boolean;
  /**
   * 在导航链接的 click 处理里同步调用(面板项则在 `router.push` 之前调用)。
   * `fallbackHref`:卡住兜底整页跳转的地址(缺省 `href`);`href` 只用于与 `pathname` 比较。
   */
  onIntent: (href: string, fallbackHref?: string) => void;
}

/**
 * 取 href 的路径部分:丢掉 `?query` 与 `#hash`,其余原样保留。
 *
 * 不做 locale 改写 —— 宿主传进来的 href 已经是本地化过的路径。
 */
export function intentPathOf(href: string): string {
  const cut = href.search(/[?#]/);
  return cut === -1 ? href : href.slice(0, cut);
}

interface IntentState {
  /** 意图的完整 href(卡住时整页跳转用,保留 query / hash)。 */
  readonly href: string;
  /** 意图的目标路径(已剥掉 query / hash)。 */
  readonly target: string;
  /** 记录意图那一刻的真实 `pathname`,用来判断导航有没有落地。 */
  readonly from: string;
  /** 单调递增,给超时定时器做身份判断(第二次点击会换目标、换定时器)。 */
  readonly token: number;
}

/** 缺省的整页跳转;没有 `window`(SSR)时什么也不做。 */
function assignLocation(href: string): void {
  if (typeof window !== "undefined") window.location.assign(href);
}

function normalisedPathOf(url: URL): string {
  let path = url.pathname;
  try {
    path = decodeURI(path);
  } catch {
    // 非法转义:按原样比较。
  }
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

/**
 * `href` 解析后的路径 + query 是否已经等于当前地址(解码、去掉末尾斜杠后比较,hash 不参与)。
 * 已经在目标页就不必整页重载 —— 例如 href 写成 `/orders/` 而 `usePathname()` 给 `/orders`,
 * 或慢导航最终重定向回了起点。无法解析(无 base URL)时按「不同」处理。
 */
export function isAtLocation(href: string, currentHref: string): boolean {
  try {
    const target = new URL(href, currentHref);
    const current = new URL(currentHref);
    return normalisedPathOf(target) === normalisedPathOf(current) && target.search === current.search;
  } catch {
    return false;
  }
}

/**
 * 卡住定时器:`token` 变化(新意图)即重置。到点仍是同一意图时:
 * - `fullLoad` 且目标不是当前地址 → `assign(href)`,**保持 pending**(整页加载期间标记与进度条不回退);
 * - 其余(`clear`、SSR、已经在目标地址)→ 只清掉意图。
 * `assign` 走 ref,宿主每次渲染传新函数不会重置计时。
 */
function useStuckTimer(active: IntentState | null, options: NavIntentOptions, clear: (token: number) => void): void {
  const { timeoutMs = NAV_INTENT_TIMEOUT_MS, stuckFallback = "fullLoad", assign = assignLocation } = options;
  const assignRef = useRef(assign);
  useEffect(() => {
    assignRef.current = assign;
  });
  const token = active?.token ?? 0;
  const href = active?.href ?? "";
  useEffect(() => {
    if (token === 0 || timeoutMs <= 0) return undefined;
    const timer = setTimeout(() => {
      const reload = stuckFallback === "fullLoad" && typeof window !== "undefined" && !isAtLocation(href, window.location.href);
      if (reload) assignRef.current(href);
      else clear(token);
    }, timeoutMs);
    return () => clearTimeout(timer);
  }, [token, href, timeoutMs, stuckFallback, clear]);
}

/** 记下用户刚选中的导航目标;`options` 控制卡住(超时未落地)时的兜底,缺省 8 秒后整页跳转。 */
export function useNavIntent(pathname: string, options: NavIntentOptions = {}): NavIntent {
  const [intent, setIntent] = useState<IntentState | null>(null);

  // 「渲染期间调整 state」:`pathname` 一旦不再等于记意图那刻的值,说明导航落地了
  // (也可能落在重定向目标上),立刻丢弃意图。这里刻意不用 useEffect + setState:
  // effect 要等提交后才跑,会多出一帧旧标记;而且陈旧的意图留在 state 里,用户按
  // 浏览器后退回到 `from` 时会被"复活"成选中态。初始 state 只由 `pathname` 决定,
  // 不会造成水合不一致。
  if (intent !== null && intent.from !== pathname) {
    setIntent(null);
  }

  const active = intent !== null && intent.from === pathname ? intent : null;
  const clear = useCallback((token: number) => {
    setIntent((current) => (current !== null && current.token === token ? null : current));
  }, []);
  useStuckTimer(active, options, clear);

  const onIntent = useCallback(
    (href: string, fallbackHref?: string) => {
      const target = intentPathOf(href);
      setIntent((current) => {
        // 点当前页不产生 pending,并撤销尚未落地的旧意图:以最后一次点击为准
        // (Next 的 router.push 同样是最后一次赢,旧意图的目标已经不是用户要去的地方了)。
        if (target === pathname) return null;
        return { href: fallbackHref ?? href, target, from: pathname, token: (current?.token ?? 0) + 1 };
      });
    },
    [pathname],
  );

  return { path: active?.target ?? pathname, pending: active !== null, onIntent };
}

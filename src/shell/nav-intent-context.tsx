"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";

import { createIntentEpisodes, intentHandlers, type IntentHandlers, type IntentSource } from "../primitives/intent-episode";
import { isPlainNavClick, type NavClickEvent } from "../router/plain-nav-click";

/**
 * EasyUI shell —— 导航意图通道:侧栏 / 窄轨 / 手机抽屉 / 底栏 / 宿主自建导航的链接把「要去哪」与「可能要去哪」交给宿主。
 *
 * - `onIntent(href)`:普通左键点击、会在当前页导航时同步调用(通常是 `useNavIntent().onIntent`,
 *   选中标记在路由提交前挪过去)。修饰键 / 中键 / `target="_blank"` / 已被 `preventDefault()` 的点击不调
 *   (见 `isPlainNavClick`);同一次点击只记一次。
 * - `onPrefetch(href)`:指针移入 / 聚焦到链接(或分区入口按钮)时调用 —— 宿主在这里预取页面或预热数据
 *   (Next:`router.prefetch(href, { kind: PrefetchKind.FULL })`)。同一个 href 在一次接触(指针停留 / 保持焦点)内只调一次,
 *   但离开后再移入、换页回来都会再调:实现必须**幂等**(重复调用不重复下单 / 不重复写)。
 *   给了它,`NextNavLink` 不再自己 `router.prefetch`。
 *
 * 处理函数存进 ref,context 的值在 Provider 生命周期内不变:宿主每次渲染传新函数也不会让整棵导航重绘,
 * 链接渲染函数(`renderLink`)因此可以是模块级常量。
 *
 * 接线在**链接自己**身上(`NextNavLink` / 缺省 `renderLink` 的 `NavIntentLink` / 宿主用 `navIntentTarget` 自接):
 * 预取挂链接的指针 / 焦点事件,意图在链接的点击处理里判断,不在容器的捕获阶段。
 *
 * 已被拦下(`defaultPrevented`)的点击不记意图。未保存提示由 `UnsavedChangesProvider`(`linkGuard`)在捕获阶段
 * 统一拦截站内链接,确认离开后由它补记意图并跳转;宿主不再包链接。
 */

export interface NavIntentHandlers {
  /**
   * 将要导航的普通左键点击,参数为目标 `href`(与当前路径同一口径)。`fallbackHref`:卡住兜底整页跳转用的地址
   * (未保存守卫确认离开时给浏览器地址,`href` 换成宿主路由口径的应用内地址);不给时用 `href`。
   */
  onIntent?: (href: string, fallbackHref?: string) => void;
  /** 指针移入 / 聚焦:宿主预取 / 预热,参数为目标 `href`。须幂等(见模块说明)。 */
  onPrefetch?: (href: string) => void;
}

/** 一次「接触」的来源:指针停留、键盘 / 点击焦点。两者都离开,这次接触才结束(去重规则见 `primitives/intent-episode`)。 */
export type NavPrefetchSource = IntentSource;

export interface NavIntentChannel {
  intent: (href: string, fallbackHref?: string) => void;
  /**
   * 开始(或延续)对 `href` 的一次接触:接触刚开始时调宿主 `onPrefetch`;没给 `onPrefetch` 时调 `fallback`
   * (链接自己的缺省预取,如 `router.prefetch`)。同一接触内重复调用不再触发。
   */
  prefetch: (href: string, source: NavPrefetchSource, fallback?: (href: string) => void) => void;
  /** 该来源离开 `href`;来源都离开后,下次移入 / 聚焦重新算一次接触。 */
  endPrefetch: (href: string, source: NavPrefetchSource) => void;
}

/** 通道本体:意图直接转交;预取按「当前接触」去重(同一时刻只有一个链接被指着 / 聚焦,与 TabList `onTabIntent` 同一套规则)。 */
function createNavIntentChannel(read: () => NavIntentHandlers): NavIntentChannel {
  const episodes = createIntentEpisodes();
  return {
    // 没有兜底地址时只传 `href`:宿主的单参数回调与断言照旧。
    intent: (href, fallbackHref) => {
      const onIntent = read().onIntent;
      if (fallbackHref === undefined) onIntent?.(href);
      else onIntent?.(href, fallbackHref);
    },
    prefetch: (href, source, fallback) => {
      if (episodes.begin(href, source)) (read().onPrefetch ?? fallback)?.(href);
    },
    endPrefetch: (href, source) => episodes.end(href, source),
  };
}

const NO_HANDLERS: NavIntentHandlers = {};
const DEFAULT_CHANNEL = createNavIntentChannel(() => NO_HANDLERS);

const NavIntentContext = createContext<NavIntentChannel>(DEFAULT_CHANNEL);

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export interface NavIntentProviderProps extends NavIntentHandlers {
  children: ReactNode;
}

/** 挂在外壳(AppShell / CompactAppFrame / 宿主自建框架)外面一次。 */
export function NavIntentProvider({ onIntent, onPrefetch, children }: NavIntentProviderProps) {
  const handlers = useRef<NavIntentHandlers>({ onIntent, onPrefetch });
  useIsomorphicLayoutEffect(() => {
    handlers.current = { onIntent, onPrefetch };
  });
  const channel = useMemo(() => createNavIntentChannel(() => handlers.current), []);
  return <NavIntentContext.Provider value={channel}>{children}</NavIntentContext.Provider>;
}

/** 当前的意图通道;没挂 `NavIntentProvider` 时不记意图,预取只走链接自己的 `fallback`。 */
export function useNavIntentChannel(): NavIntentChannel {
  return useContext(NavIntentContext);
}

/** 展开到**链接**(没有链接元素时才是入口按钮)上的预取处理。 */
export type NavPrefetchHandlers = IntentHandlers;

export interface NavIntentTarget {
  /** 展开到链接上:指针移入 / 聚焦开始一次接触并预取,离开 / 失焦结束。 */
  prefetchHandlers: NavPrefetchHandlers;
  /**
   * 在链接的点击处理里调用:普通左键、同窗口打开、未被 `preventDefault()` 的点击记意图(见 `isPlainNavClick`)。
   * 同一次点击只记一次 —— 外壳的 `onNavigate` 与链接自己都调它也不会记两次。
   */
  onLinkClick: (event: NavClickEvent) => void;
}

/** 已记过意图的点击(按原生事件):同一次点击经外壳与链接两处调用只记一次。 */
const recordedClicks = new WeakSet<object>();

function claimClick(event: NavClickEvent): boolean {
  const key = (event as NavClickEvent & { nativeEvent?: object }).nativeEvent ?? event;
  if (recordedClicks.has(key)) return false;
  recordedClicks.add(key);
  return true;
}

/**
 * 一个导航目标(链接 / 分区首页)的意图与预取接线。`fallbackPrefetch`:没挂 `onPrefetch` 时链接自己的预取。
 * 触摸没有「悬停」:触摸指针的 `pointerleave`(抬手即发)不结束接触,同一次点按随后的聚焦不再重复预取。
 */
export function navIntentTarget(
  channel: NavIntentChannel,
  href: string,
  target?: string,
  fallbackPrefetch?: (href: string) => void,
): NavIntentTarget {
  return {
    prefetchHandlers: intentHandlers(
      (source) => channel.prefetch(href, source, fallbackPrefetch),
      (source) => channel.endPrefetch(href, source),
    ),
    onLinkClick: (event) => {
      if (isPlainNavClick(event, target) && claimClick(event)) channel.intent(href);
    },
  };
}

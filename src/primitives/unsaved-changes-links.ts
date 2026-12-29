"use client";

/**
 * 站内链接守卫 —— `UnsavedChangesProvider` 内部使用,纯 DOM,与路由框架无关。
 *
 * 有脏来源时在 `window` 捕获阶段(先于 React 的点击处理、先于宿主 Link 的路由跳转)看每一次点击:
 * 落在 `<a href>` 上、会在当前窗口导航(`isPlainNavClick`:无修饰键、非中键、没被 `preventDefault()`、
 * 非 `target="_blank"`、非 `download`)、同源、且路径或查询串变了(只改 `#锚点` 不算离开)的,
 * 先 `preventDefault()` 再问。被拦下的点击照常冒泡给 React:外壳的 `onNavigate` 照样关抽屉,
 * 但链接自己(`NavIntentLink` / `NextNavLink` / 宿主 Link)看到的是已被拦下的点击 —— 不记导航意图、不跳转。
 * 用户确认离开后由 Provider 记意图并经宿主路由跳转(`go(href, options)`):链接的 `replace` / `scroll`
 * 从被点的 `<a>` 上的 `data-nav-*` 标记读回(库内链接都会写,见 `router/nav-behavior-attrs.ts`)。
 *
 * 外站链接不拦(交给 `beforeunload`)。多个 Provider(嵌套)共用一个监听:一次点击依次询问各自脏的 Provider,
 * 任一选「留下」即停;询问进行中再点别的链接一律吞掉,不会叠第二个确认。
 */

import { useEffect, useRef } from "react";

import { navOptionsOf } from "../router/nav-behavior-attrs";
import { isPlainNavClick } from "../router/plain-nav-click";
import type { NavigateOptions } from "../router/router";
import { forgetLinkDecision, noteLinkDecision } from "./leave-confirm-signal";

/**
 * 宿主的「这次跳转算不算离开」:内置规则(同源、路径或查询串变化)之外再过一道。
 * 例:草稿住在页签之上、`?tab=` 切换不丢草稿 —— `(target) => target.pathname !== window.location.pathname`。
 */
export type LinkLeaveFilter = (target: URL, anchor: HTMLAnchorElement) => boolean;

export interface LinkGuardSubscriber {
  confirmLeave: () => Promise<boolean>;
  filter?: LinkLeaveFilter;
  /**
   * 确认离开后:记导航意图 + 经宿主路由跳转到 `target` —— 被点链接解析后的绝对地址(已核对同源),
   * 即浏览器本会打开的地址(路由框架补过的前缀如 `basePath` 都在里面;怎么换回应用内地址由路由适配器决定)。
   * `options`:被点链接的 `replace` / `scroll`(没标记时 `undefined`)。
   */
  go: (target: URL, options?: NavigateOptions) => void;
}

const subscribers = new Set<LinkGuardSubscriber>();
let asking = false;

interface LeavingLink {
  anchor: HTMLAnchorElement;
  url: URL;
}

function downloadOf(anchor: HTMLAnchorElement): string | undefined {
  return anchor.hasAttribute("download") ? (anchor.getAttribute("download") ?? "") : undefined;
}

/** 这次点击是不是一次站内离开:普通点击、链接在当前窗口打开、同源、路径或查询串变了。 */
function leavingLink(event: MouseEvent): LeavingLink | null {
  const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!(anchor instanceof HTMLAnchorElement)) return null;
  if (!isPlainNavClick(event, anchor.target, downloadOf(anchor))) return null;
  const current = new URL(window.location.href);
  let url: URL;
  try {
    url = new URL(anchor.href, current);
  } catch {
    return null;
  }
  if (url.origin !== current.origin) return null;
  if (url.pathname === current.pathname && url.search === current.search) return null;
  return { anchor, url };
}

async function askAll(asked: LinkGuardSubscriber[]): Promise<boolean> {
  for (const subscriber of asked) {
    if (!(await subscriber.confirmLeave())) return false;
  }
  return true;
}

function onClick(event: MouseEvent): void {
  // 同一个事件对象被脚本再次派发时,上一次登记而没被读走的结果作废(这次派发与那次确认无关)。
  forgetLinkDecision(event);
  const link = leavingLink(event);
  if (!link) return;
  const asked = [...subscribers].filter((subscriber) => subscriber.filter?.(link.url, link.anchor) ?? true);
  if (asked.length === 0) return;
  event.preventDefault();
  if (asking) return;
  asking = true;
  const options = navOptionsOf(link.anchor);
  // 跳转交给第一个被问到的 Provider:React 先挂子组件的 effect,同时变脏时内层(离页面最近、路由最具体)先登记。
  const target = asked[0];
  const decision = askAll(asked);
  // 链接页签按这次点击读总结果(内层「离开」、外层「留下」也是留下),不借别的在途询问。
  noteLinkDecision(event, decision);
  void decision.then((leave) => {
    asking = false;
    if (leave) target.go(link.url, options);
  });
}

function subscribe(subscriber: LinkGuardSubscriber): () => void {
  if (subscribers.size === 0) window.addEventListener("click", onClick, { capture: true });
  subscribers.add(subscriber);
  return () => {
    subscribers.delete(subscriber);
    if (subscribers.size === 0) window.removeEventListener("click", onClick, { capture: true });
  };
}

/**
 * `active` 为真(有脏来源,且宿主没关 `linkGuard`)时守住站内链接。处理函数存进 ref:
 * 宿主每次渲染传新的 `filter` / `go` 不会反复摘挂监听。
 */
export function useLinkLeaveGuard(active: boolean, subscriber: LinkGuardSubscriber): void {
  const latest = useRef(subscriber);
  useEffect(() => {
    latest.current = subscriber;
  });
  useEffect(() => {
    if (!active) return undefined;
    return subscribe({
      confirmLeave: () => latest.current.confirmLeave(),
      filter: (url, anchor) => latest.current.filter?.(url, anchor) ?? true,
      go: (url, options) => latest.current.go(url, options),
    });
  }, [active]);
}

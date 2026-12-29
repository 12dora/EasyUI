"use client";

/**
 * 浏览器 / WebView 后退守卫 —— `UnsavedChangesProvider` 内部使用,纯 `window`,与路由框架无关。
 *
 * 做法:页面变脏时在当前地址上多压一条**同址**记录(守卫记录),用户后退先退到它(地址不变),
 * 在 `popstate` 捕获阶段截下、不让路由处理,再 `confirmLeave()`:
 * - 留下:`history.forward()` 回到守卫记录并吞掉那次 `popstate` —— 不再重压。脏表单期间宿主 `router.replace()`
 *   过地址(`?tab=2`、`/new` → `/123/edit`)时,守卫记录上是**新**地址,前进回去地址栏与页面一致;
 *   重压会把后退落脚处的旧地址 / 旧 state 又写成当前页。前进没有发生(记录被别的 `pushState` 截断)时,
 *   超时后按**此刻**的地址压一条新守卫记录;
 * - 离开:正常后退多退一步;若浏览器已落在别处(长按历史、连按两次),把这次 `popstate` 补发给路由;
 *   若后退没有发生(已是第一条记录),同样前进回守卫记录,守卫不会就此失效。
 *
 * 认「当前是不是守卫记录」既不靠 `history.state` 上的记号(Next 的 `router.refresh()` / Server Action 会
 * `replaceState` 整个换掉 state),也不靠地址(`router.replace()` 会改它):只按**历史位置**——
 * 模块级记一份 `history.length` 并跟踪「是否站在守卫记录上」。`replaceState` 不改长度,所以换地址 / 换 state
 * 之后仍认得;别的 `pushState` 会让长度变化,于是不再被当作守卫记录。
 *
 * 清理:页面变干净 / 卸载后稍等(让紧随其后的路由跳转先落地),若仍站在守卫记录上就 `history.back()`
 * 一步并吞掉那次 `popstate`,编辑 → 保存循环不会在历史里越堆越多;若路由已经跳走,守卫记录留在原处
 * (无害:同址一步),不再回退。
 * 这段等待(`HISTORY_GUARD_RELEASE_MS`)保留:宿主「保存后 `router.push()`」「确认后关弹窗」这类自己发起的跳转,
 * 守卫看不到它会不会来、何时 `pushState`,只能等一拍再看历史位置。守卫自己确认的离开(站内链接)顺序是确定的:
 * 跳转之前先 `abandonGuardEntry()`,清理不再回退 —— 不会和随后的整页跳转 / 路由 `pushState` 抢历史。
 *
 * 多个 Provider(嵌套)共用同一条守卫记录与同一个 `popstate` 监听:一次后退依次询问各自脏的 Provider,
 * 任一选「留下」即停;确认进行中再来的后退一律吞掉,不会产生第二个等待者。
 */

import { useEffect } from "react";

/** `history.state` 上的记号:仅用于「前进 / 后退落回自己的守卫记录」放行,不作为是否守卫记录的依据。 */
const GUARD_MARK = "__easyLeaveGuard";

/** 变干净后等多久再回退守卫记录(让紧随其后的路由跳转先落地)。 */
export const HISTORY_GUARD_RELEASE_MS = 100;
/** 「离开」后多久没等到 `popstate` 就认定后退没发生(已是第一条记录),守卫重新上膛。 */
export const HISTORY_GUARD_LEAVE_TIMEOUT_MS = 400;

interface GuardedPage {
  href: string;
  state: Record<string, unknown>;
}

interface GuardSubscriber {
  confirmLeave: () => Promise<boolean>;
}

/** 自己发起的那次 `history.back()` / `forward()` 带来的 `popstate`:清理回退(守卫记录作废) / 前进回守卫记录。 */
type SwallowKind = "cleanup" | "return";

interface GuardRuntime {
  subscribers: Set<GuardSubscriber>;
  page: GuardedPage | null;
  /** 守卫记录所在位置:压入(或落回)时的 `history.length`;`replaceState` 不改它,别的 `pushState` 会改。 */
  guardLength: number | null;
  /** 是否站在守卫记录上(截下一次后退后为假,重新压入后为真)。 */
  atGuard: boolean;
  prevHref: string;
  asking: boolean;
  /** 用户确认离开,后续 popstate 放行给路由。 */
  releasing: boolean;
  /** 自己发起的回退 / 前进,吞掉它的 popstate。 */
  swallowing: SwallowKind | null;
  installed: boolean;
  releaseTimer: ReturnType<typeof setTimeout> | null;
  leaveTimer: ReturnType<typeof setTimeout> | null;
  swallowTimer: ReturnType<typeof setTimeout> | null;
}

const rt: GuardRuntime = {
  subscribers: new Set(),
  page: null,
  guardLength: null,
  atGuard: false,
  prevHref: "",
  asking: false,
  releasing: false,
  swallowing: null,
  installed: false,
  releaseTimer: null,
  leaveTimer: null,
  swallowTimer: null,
};

function stateOf(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? { ...(value as Record<string, unknown>) } : {};
}

function hasGuardMark(state: unknown): boolean {
  return Boolean(stateOf(state)[GUARD_MARK]);
}

function currentPage(): GuardedPage {
  const state = stateOf(window.history.state);
  delete state[GUARD_MARK];
  return { href: window.location.href, state };
}

/** 只有 hash 不同(页内 `#锚点` 前进 / 后退):同源、同路径、同查询串。 */
function isHashOnlyChange(from: string, to: string): boolean {
  if (from === to) return false;
  try {
    const a = new URL(from);
    const b = new URL(to);
    return a.origin === b.origin && a.pathname === b.pathname && a.search === b.search;
  } catch {
    return false;
  }
}

function clearTimer(key: "releaseTimer" | "leaveTimer" | "swallowTimer"): void {
  const timer = rt[key];
  if (timer !== null) clearTimeout(timer);
  rt[key] = null;
}

function isGuardEntry(): boolean {
  return rt.guardLength !== null && rt.atGuard && window.history.length === rt.guardLength;
}

/** 压一条同址守卫记录;沙箱 iframe 等环境 `pushState` 会抛,此时放弃拦截而不是让页面崩。 */
function pushGuard(page: GuardedPage): void {
  try {
    window.history.pushState({ ...page.state, [GUARD_MARK]: true }, "", page.href);
  } catch {
    return;
  }
  rt.page = page;
  rt.guardLength = window.history.length;
  rt.atGuard = true;
  rt.prevHref = window.location.href;
}

/**
 * 前进回守卫记录并吞掉那次 `popstate`。前进没发生(守卫记录已被别的 `pushState` 截断)就按**此刻**的
 * 地址与 state 压一条新的,不会把旧地址写成当前页。
 */
function returnToGuard(): void {
  rt.swallowing = "return";
  clearTimer("swallowTimer");
  rt.swallowTimer = setTimeout(() => {
    rt.swallowTimer = null;
    rt.swallowing = null;
    if (rt.subscribers.size > 0) pushGuard(currentPage());
    syncListeners();
  }, HISTORY_GUARD_LEAVE_TIMEOUT_MS);
  window.history.forward();
}

function beginRelease(): void {
  rt.releasing = true;
  const page = rt.page;
  if (!page || window.location.href !== page.href) {
    window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
    return;
  }
  // 已是第一条记录时 back() 什么也不会发生:等不到 popstate 就把守卫重新立起来。
  rt.leaveTimer = setTimeout(() => {
    rt.leaveTimer = null;
    rt.releasing = false;
    returnToGuard();
  }, HISTORY_GUARD_LEAVE_TIMEOUT_MS);
  window.history.back();
}

async function askAll(): Promise<boolean> {
  for (const subscriber of [...rt.subscribers]) {
    if (!(await subscriber.confirmLeave())) return false;
  }
  return true;
}

/**
 * 确认期间页面已变干净(「保存并离开」保存成功、守卫已撤)又选了离开:不再走守卫的放行流程,
 * 直接补完那次后退 —— 仍在原地址就再退一步,已落在别处就把 popstate 补发给路由。
 */
function leaveUnguarded(): void {
  const page = rt.page;
  if (page && window.location.href !== page.href) {
    window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
    return;
  }
  window.history.back();
}

function finishAsk(leave: boolean): void {
  rt.asking = false;
  if (rt.subscribers.size === 0) {
    if (leave) leaveUnguarded();
    return;
  }
  if (leave) beginRelease();
  else returnToGuard();
}

function interceptBack(): void {
  rt.atGuard = false;
  rt.asking = true;
  void askAll().then(finishAsk);
}

function onPopState(event: PopStateEvent): void {
  const previous = rt.prevHref;
  rt.prevHref = window.location.href;
  if (rt.swallowing) {
    const kind = rt.swallowing;
    rt.swallowing = null;
    clearTimer("swallowTimer");
    event.stopImmediatePropagation();
    // 前进回来时守卫若已被释放(页面期间变干净),不再把它当作站着的守卫记录。
    if (kind === "return" && rt.subscribers.size > 0) {
      rt.atGuard = true;
      rt.guardLength = window.history.length;
    }
    syncListeners();
    return;
  }
  if (rt.releasing) {
    clearTimer("leaveTimer");
    return;
  }
  if (rt.subscribers.size === 0) return;
  if (isHashOnlyChange(previous, window.location.href)) return;
  if (hasGuardMark(event.state)) {
    rt.atGuard = true;
    rt.guardLength = window.history.length;
    return;
  }
  event.stopImmediatePropagation();
  if (!rt.asking) interceptBack();
}

function onHashChange(): void {
  rt.prevHref = window.location.href;
}

function syncListeners(): void {
  const want = rt.subscribers.size > 0 || rt.swallowing !== null;
  if (want === rt.installed) return;
  rt.installed = want;
  if (want) {
    window.addEventListener("popstate", onPopState, { capture: true });
    window.addEventListener("hashchange", onHashChange);
  } else {
    window.removeEventListener("popstate", onPopState, { capture: true });
    window.removeEventListener("hashchange", onHashChange);
  }
}

function releaseGuardEntry(): void {
  rt.releaseTimer = null;
  // 延时到点时页面可能已卸载(测试环境拆掉 window):没有 history 可回退。
  if (rt.subscribers.size > 0 || typeof window === "undefined") return;
  if (isGuardEntry()) {
    rt.swallowing = "cleanup";
    rt.swallowTimer = setTimeout(() => {
      rt.swallowTimer = null;
      rt.swallowing = null;
      syncListeners();
    }, HISTORY_GUARD_LEAVE_TIMEOUT_MS);
    window.history.back();
  }
  rt.guardLength = null;
  rt.page = null;
  rt.atGuard = false;
  syncListeners();
}

function acquireGuard(subscriber: GuardSubscriber): () => void {
  clearTimer("releaseTimer");
  if (rt.subscribers.size === 0) rt.releasing = false;
  rt.subscribers.add(subscriber);
  syncListeners();
  if (!isGuardEntry()) pushGuard(currentPage());
  return () => {
    rt.subscribers.delete(subscriber);
    if (rt.subscribers.size > 0) return;
    clearTimer("leaveTimer");
    rt.releaseTimer = setTimeout(releaseGuardEntry, HISTORY_GUARD_RELEASE_MS);
  };
}

/**
 * 守卫自己确认的离开即将发起跳转:放弃清理回退(守卫记录留在原处,同址一步无害)。
 * 否则页面在「保存并离开」途中变干净时,清理的 `history.back()` 会和随后的跳转抢历史 —— 整页跳转可能被它取消。
 */
export function abandonGuardEntry(): void {
  rt.atGuard = false;
}

/**
 * `active` 为真(存在脏来源,且宿主没关 `historyGuard`)时守住后退;转假或卸载时按上面的「清理」收尾。
 * 干净时不压栈;已站在守卫记录上时不重复压。
 */
export function useHistoryLeaveGuard(active: boolean, confirmLeave: () => Promise<boolean>): void {
  useEffect(() => {
    if (!active) return undefined;
    return acquireGuard({ confirmLeave });
  }, [active, confirmLeave]);
}

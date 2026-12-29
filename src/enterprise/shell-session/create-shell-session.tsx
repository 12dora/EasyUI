"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import { AccountPreferenceProvider, type AccountPreferenceProviderProps } from "../account-preference";
import { createShellIdentityStore, type ShellIdentityStore } from "./identity-store";
import { createNotificationReadChannel } from "./notification-read-channel";
import { onboardingReady } from "./session-rules";
import type { EnterpriseShellEjectReason, EnterpriseShellNotificationReadEvent, EnterpriseShellResetReason, EnterpriseShellSessionAdapter, EnterpriseShellSessionIdentity, EnterpriseShellSessionOptions } from "./types";
import { createUseShellIdentity, type EnterpriseShellIdentityParams, type EnterpriseShellIdentityState } from "./use-shell-identity";
import { createUseShellNotifications } from "./use-shell-notifications";
import { useNotificationReadSync, type NotificationReadSyncOptions, type NotificationReadSyncResult } from "./use-notification-read-sync";

export type BoundAccountPreferenceProviderProps = Omit<AccountPreferenceProviderProps, "generation" | "onSaved" | "identity" | "locale" | "userPending"> & {
  identity: EnterpriseShellSessionIdentity;
  /** 身份快照的语言(与 `useShellIdentity` 的 `locale` 一致)。 */
  locale: string;
};

export interface EnterpriseShellSession<I extends EnterpriseShellSessionIdentity, U> {
  /** 身份快照存储:退出登录 / 改密成功时调 `store.clear()`,错误上报读 `store.reportAccountId(locale)`。 */
  store: ShellIdentityStore<I>;
  /** `/auth/me` 加载 + 强制改密门 + 凭据失效踢回登录页;不可达不踢(有身份保留,没有身份返回 `unavailable`)。 */
  useShellIdentity: (params: EnterpriseShellIdentityParams<U, I>) => EnterpriseShellIdentityState<I>;
  /**
   * 通知中心数据与乐观忽略(只在顶栏组件里调用)。第 4 个参数 `{ locale, labels, onNotificationError }` 可省略:
   * 失败缺省按界面语言出 toast,见 `EnterpriseShellNotificationsOptions`。铃铛的「全部已读」走 `markAllNotificationsRead`。
   */
  useShellNotifications: ReturnType<typeof createUseShellNotifications>;
  /**
   * 低层入口:顶栏之外自己调了接口后告诉铃铛乐观更新;见 `EnterpriseShellNotificationReadEvent`。
   * 单条与全部已读请直接用 `markNotificationRead` / `markAllNotificationsRead`(自带接口调用、前后事件与失败撤回)。
   */
  publishNotificationRead: (event: EnterpriseShellNotificationReadEvent) => void;
  /**
   * 订阅同一条已读事件(铃铛与通知页的单条 / 全部已读都会发 `start` → `success` / `failure`);返回退订函数。
   * 通知页等自己取数的页面据此同步:如收到本账号的 `{ all: true }` 时 `start` 乐观隐藏、`success` 失效重取、`failure` 撤回。
   */
  subscribeNotificationRead: (listener: (event: EnterpriseShellNotificationReadEvent) => void) => () => void;
  /** 自己取数的通知列表跟着已读事件藏起 / 撤回(已绑好 `subscribe`);见 `useNotificationReadSync`。 */
  useNotificationReadSync: <T>(items: readonly T[] | null | undefined, options: Omit<NotificationReadSyncOptions<T>, "subscribe">) => NotificationReadSyncResult<T>;
  /**
   * 顶栏之外标一条已读:调 `notifications.markRead`(没有则 `dismiss`),前后各发一次已读事件;失败时铃铛撤回,Promise 照常 reject。
   * `accountKey` 是发起时的账号(与 `useShellNotifications` 的同名参数一致),换了人的回调不会改到新账号的铃铛。
   * 没有 `notifications` adapter 时什么也不做、直接 resolve。
   */
  markNotificationRead: (id: string, accountKey?: string) => Promise<void>;
  /**
   * 「全部已读」(通知页与铃铛共用这一条路径):调 `notifications.dismissAll`,
   * 铃铛清空列表、角标归零;失败时铃铛撤回并重拉,Promise 照常 reject。`accountKey` 同 `markNotificationRead`。
   * 同一账号上一次还在途时再调,返回在途那一次(不重复调接口)。没有 `notifications` adapter 时什么也不做、直接 resolve。
   */
  markAllNotificationsRead: (accountKey?: string) => Promise<void>;
  /**
   * 宿主主动登出 / 踢出(如后台静默复查确认上游已登出),`reason` 缺省 `auth`。挂着 `useShellIdentity` 时走它的踢出流程
   * (`onEject` → 清快照 → `endLocalSession` → 跳登录页),**不**经过 `onAuthFailure`;与在途的踢出 / 接手合并成一次。
   * 没挂时(推迟一个微任务确认,子组件布局 effect 里调用也能等到外壳接上)只清快照并 `endLocalSession`,不跳转。
   */
  signOut: (reason?: EnterpriseShellEjectReason) => void;
  /** 登记按账号分区的缓存重置(换账号与会话结束时调用);返回注销函数。等同 `store.registerReset`。 */
  registerReset: (reset: (reason: EnterpriseShellResetReason) => void) => () => void;
  /**
   * 登记「身份就绪时绑定」(与 `registerReset` 对称):某个账号成为当前身份时(首帧种子 / 快照、登录后、换账号后,
   * 换账号的重置已先跑完)在 `useShellIdentity` 渲染期调用一次,先于子组件渲染 —— 页面第一批请求之前分区缓存已绑好。
   * 一个抛错不拦后面的;返回注销函数。等同 `store.registerBind`。
   */
  registerBind: (bind: (identity: I) => void) => () => void;
  /** 外壳把已放行的身份交给页面。 */
  ShellIdentityProvider: (props: { identity: I; children: ReactNode }) => ReactNode;
  /** 页面读外壳身份;外壳外调用会抛错(说明接线有误)。 */
  useSessionIdentity: () => I;
  /** 已绑定会话代数与快照写回的账户偏好 Provider。 */
  AccountPreferenceProvider: (props: BoundAccountPreferenceProviderProps) => ReactNode;
  onboardingReady: typeof onboardingReady;
}

type SignOutTarget = (reason: EnterpriseShellEjectReason) => void;

/**
 * `signOut` 的转接闩:挂着的 `useShellIdentity` 登记自己的踢出入口(后挂的优先),有就立即走它的踢出流程。
 * 没有登记时推迟一个微任务再定:子组件的布局 effect 先于外壳的登记运行,同一次提交里外壳随后就会接上;
 * 届时仍没有才只清快照与凭据。推迟期间的重复调用并入同一次。
 */
function createSignOutLatch(end: () => void) {
  const targets: SignOutTarget[] = [];
  let deferred = false;
  const subscribe = (target: SignOutTarget) => {
    targets.push(target);
    return () => {
      const index = targets.lastIndexOf(target);
      if (index >= 0) targets.splice(index, 1);
    };
  };
  const current = (): SignOutTarget | undefined => targets[targets.length - 1];
  const signOut = (reason: EnterpriseShellEjectReason = "auth") => {
    const target = current();
    if (target) { target(reason); return; }
    if (deferred) return;
    deferred = true;
    queueMicrotask(() => {
      deferred = false;
      const late = current();
      if (late) late(reason);
      else end();
    });
  };
  return { subscribe, signOut };
}

/**
 * EasyAuth 外壳会话:各宿主原先各复制一份的 `use-shell-identity` / `use-shell-notifications` /
 * `identity-cache` / 账户偏好接线,收成一个工厂。在模块顶层调用一次(存储是模块级单例):
 *
 *   export const shellSession = createEnterpriseShellSession(adapter, { storageKey: "app.shell.identity" });
 *
 * 路由走 `EasyRouterProvider`(未挂时退回 `window.location.replace`);差异全部走选项,没有宿主分支。
 */
export function createEnterpriseShellSession<I extends EnterpriseShellSessionIdentity, U = unknown>(
  adapter: EnterpriseShellSessionAdapter<I, U>,
  options: EnterpriseShellSessionOptions,
): EnterpriseShellSession<I, U> {
  const store = createShellIdentityStore<I>({
    storageKey: options.storageKey,
    storageVersion: options.storageVersion,
    parse: adapter.parseSnapshot,
    serialize: adapter.serializeSnapshot,
    onAccountSwitch: options.onAccountSwitch,
    onSessionCleared: options.onSessionCleared,
  });
  const IdentityContext = createContext<I | null>(null);
  function ShellIdentityProvider({ identity, children }: { identity: I; children: ReactNode }) {
    return <IdentityContext.Provider value={identity}>{children}</IdentityContext.Provider>;
  }
  function useSessionIdentity(): I {
    const identity = useContext(IdentityContext);
    if (!identity) throw new Error("外壳身份不可用:请在 ShellIdentityProvider 内调用 useSessionIdentity");
    return identity;
  }
  function BoundAccountPreferenceProvider(props: BoundAccountPreferenceProviderProps) {
    const generation = useSyncExternalStore(store.subscribe, store.generation, store.generation);
    const confirmed = useSyncExternalStore(store.subscribe, () => store.preferencesConfirmed(props.identity.accountId), () => false);
    return <AccountPreferenceProvider {...props} generation={generation} userPending={!confirmed} onSaved={store.patchPreference} />;
  }
  const signOutLatch = createSignOutLatch(() => { store.clear(); adapter.endLocalSession(); });
  const readChannel = createNotificationReadChannel();
  /** 一次已读变更:前后各发一次事件(`start` → `success` / `failure`),失败照常抛出。 */
  const markWithEvents = async (event: Omit<EnterpriseShellNotificationReadEvent, "phase">, call: () => Promise<unknown>) => {
    readChannel.publish({ ...event, phase: "start" });
    try {
      await call();
    } catch (cause) {
      readChannel.publish({ ...event, phase: "failure" });
      throw cause;
    }
    readChannel.publish({ ...event, phase: "success" });
  };
  const markNotificationRead = async (id: string, accountKey?: string) => {
    const notifications = adapter.notifications;
    if (!notifications) return;
    const call = notifications.markRead ?? notifications.dismiss;
    await markWithEvents({ id, accountKey }, () => call(id));
  };
  // 同一账号并发的全部已读合并成一次:铃铛按发生顺序配对 all 事件,两次交错且一次失败会配错。
  const allReadInflight = new Map<string | undefined, Promise<void>>();
  /** 内部版本:`joined` = 并入了别人发起的在途那一次(失败由发起方提示,铃铛不再重复提示)。 */
  const startMarkAllRead = (accountKey?: string): { run: Promise<void>; joined: boolean } => {
    const notifications = adapter.notifications;
    if (!notifications) return { run: Promise.resolve(), joined: false };
    const inflight = allReadInflight.get(accountKey);
    if (inflight) return { run: inflight, joined: true };
    const run = markWithEvents({ all: true, accountKey }, () => notifications.dismissAll())
      .finally(() => { allReadInflight.delete(accountKey); });
    allReadInflight.set(accountKey, run);
    return { run, joined: false };
  };
  const markAllNotificationsRead = (accountKey?: string): Promise<void> => startMarkAllRead(accountKey).run;
  function useBoundNotificationReadSync<T>(items: readonly T[] | null | undefined, syncOptions: Omit<NotificationReadSyncOptions<T>, "subscribe">): NotificationReadSyncResult<T> {
    return useNotificationReadSync(items, { ...syncOptions, subscribe: readChannel.subscribe });
  }
  return {
    store,
    useShellIdentity: createUseShellIdentity({ adapter, options, store, subscribeSignOut: signOutLatch.subscribe }),
    useShellNotifications: createUseShellNotifications({
      adapter: adapter.notifications,
      idleTimeoutMs: options.idleTimeoutMs,
      channel: readChannel,
      labels: options.labels,
      markAllRead: startMarkAllRead,
      currentLocale: store.currentLocale,
      sessionMark: () => `${store.epoch()}:${store.generation()}`,
    }),
    publishNotificationRead: readChannel.publish,
    subscribeNotificationRead: readChannel.subscribe,
    useNotificationReadSync: useBoundNotificationReadSync,
    markNotificationRead,
    markAllNotificationsRead,
    signOut: signOutLatch.signOut,
    registerReset: store.registerReset,
    registerBind: store.registerBind,
    ShellIdentityProvider,
    useSessionIdentity,
    AccountPreferenceProvider: BoundAccountPreferenceProvider,
    onboardingReady,
  };
}

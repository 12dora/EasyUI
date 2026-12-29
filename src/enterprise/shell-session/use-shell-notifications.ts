"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { mergeLabels, uiLocaleOf } from "../../label-locale";
import { toast, toastBus } from "../../toast";
import type { EnterpriseNotificationLoadMore } from "../notification-list";
import type { EnterpriseTopbarActionsProps } from "../topbar-actions";
import { scheduleWhenIdle } from "./load-order";
import { NotificationFeed, type NotificationFeedReporter } from "./notification-feed";
import type { NotificationReadChannel } from "./notification-read-channel";
import { SHELL_SESSION_LABEL_CATALOG, type EnterpriseShellSessionLabels } from "./session-labels";
import { SHELL_UNREACHABLE_TOAST_ID } from "./use-load-failure";
import type { EnterpriseShellNotificationAction, EnterpriseShellNotificationsAdapter, EnterpriseShellNotificationsOptions } from "./types";

/**
 * `useShellNotifications` 的返回值:直接传给顶栏 `notifications`;通知页把 `loadMore` 原样交给 `EnterpriseNotificationList`
 * (同一个对象,铃铛与通知页的「加载更多」同一套接线),外加 `refresh`。
 */
export interface EnterpriseShellNotificationsState extends NonNullable<EnterpriseTopbarActionsProps["notifications"]> {
  /** 分页「加载更多」(非分页模式 `hasMore` 恒为 false、不显示)。 */
  loadMore: EnterpriseNotificationLoadMore;
  /** 重拉列表(分页模式回到第一页)。 */
  refresh: () => Promise<void>;
}

/** 范围每变一次就换一代(渲染期同步,React「随 props 重置 state」):权限关了又开回到同一账号也是新的一代。 */
function useScope(enabled: boolean, accountKey: string): string {
  const range = `${enabled ? 1 : 0}:${accountKey}`;
  const [seen, setSeen] = useState({ range, epoch: 0 });
  if (seen.range !== range) setSeen({ range, epoch: seen.epoch + 1 });
  return `${seen.epoch}:${range}`;
}

/** 角标失败提示的固定 id:重复失败只出一张,下一次取到角标时收起。 */
export const SHELL_NOTIFICATIONS_UNREAD_TOAST_ID = "shell-session-notifications-unread";

/**
 * 各类失败的缺省提示文案键;`null` = 不弹 toast(列表 / 加载更多失败铃铛下拉里已有行内错误,只交给宿主回调)。
 */
const FAILURE_LABEL: Record<EnterpriseShellNotificationAction, keyof EnterpriseShellSessionLabels | null> = {
  page: null,
  unread: "notificationsLoadFailed",
  dismiss: "markReadFailed",
  markRead: "markReadFailed",
  dismissAll: "markAllReadFailed",
};

/** 会话层交给报告口的只读来源。 */
interface ReporterSession {
  labels: Partial<EnterpriseShellSessionLabels> | undefined;
  /** 身份存储最近用的界面语言;钩子没给 `locale` 时用它。 */
  currentLocale: () => string | null;
  /** 会话标记(纪元 + 代数):登出 / 被踢出 / 换人时变化。 */
  sessionMark: () => string;
}

interface ReporterInputs {
  options: EnterpriseShellNotificationsOptions | undefined;
  /** 钩子仍挂着;卸载之后(如被踢回登录页)迟到的结果不提示。 */
  mounted: boolean;
}

/** 某个 id 的提示还在(可见或排队)。 */
function toastShowing(id: string): boolean {
  const mine = (item: { id: string }) => item.id === id;
  return toastBus.getSnapshot().some(mine) || toastBus.getQueueSnapshot().some(mine);
}

/**
 * 角标警告按轮次出(与「连不上服务器」提示同一思路):一轮失败只出一张 —— 还在就不重弹(同 id 替换会重置位置与计时),
 * 用户关掉或到时消失后本轮也不再补出,直到角标取到一次(或会话标记变了)才开新一轮。
 * 「连不上服务器」提示在场时不叠加(那句已经说明了原因),也不占用本轮。
 */
function createUnreadRound(sessionMark: () => string) {
  let shownIn: string | null = null;
  return {
    show: (message: string) => {
      const mark = sessionMark();
      if (shownIn === mark || toastShowing(SHELL_UNREACHABLE_TOAST_ID)) return;
      shownIn = mark;
      toast.warning(message, { id: SHELL_NOTIFICATIONS_UNREAD_TOAST_ID });
    },
    reset: () => {
      shownIn = null;
      toast.dismiss(SHELL_NOTIFICATIONS_UNREAD_TOAST_ID);
    },
  };
}

/** 缺省反馈:先交给宿主回调,再按界面语言出 toast(文案为 `""` 不出);角标成功时收起角标提示、开新一轮。 */
function toastReporter(session: ReporterSession, read: () => ReporterInputs): NotificationFeedReporter {
  const unreadRound = createUnreadRound(session.sessionMark);
  return {
    session: session.sessionMark,
    failed: (action, cause) => {
      const { options, mounted } = read();
      if (!mounted) return;
      options?.onNotificationError?.({ action, cause });
      const key = FAILURE_LABEL[action];
      if (key === null) return;
      const locale = options?.locale ?? session.currentLocale();
      const message = mergeLabels(mergeLabels(SHELL_SESSION_LABEL_CATALOG[uiLocaleOf(locale)], session.labels), options?.labels)[key];
      if (!message) return;
      if (action === "unread") unreadRound.show(message);
      else toast.error(message);
    },
    succeeded: (action) => {
      if (action === "unread" && read().mounted) unreadRound.reset();
    },
  };
}

/** 报告口只建一次(数据源不因文案 / 回调换引用而换代),每次读最新的语言、文案与回调。 */
function useReporter(session: ReporterSession, options: EnterpriseShellNotificationsOptions | undefined): NotificationFeedReporter {
  const latest = useRef<ReporterInputs>({ options, mounted: false });
  useEffect(() => { latest.current = { ...latest.current, options }; });
  // StrictMode 的卸载 / 重挂会把标记翻回来;真正卸载之后保持 false。
  useEffect(() => {
    latest.current = { ...latest.current, mounted: true };
    return () => { latest.current = { ...latest.current, mounted: false }; };
  }, []);
  return useMemo(() => toastReporter(session, () => latest.current), [session]);
}

/** 每个范围一份数据源;换范围时旧的作废(回调不再改状态、不再发请求、不再报告),新的首拉先等旧的在途请求结束。 */
function useFeed(adapter: EnterpriseShellNotificationsAdapter, scope: string, reporter: NotificationFeedReporter): NotificationFeed {
  const previous = useRef<NotificationFeed | null>(null);
  // 只随范围换代;adapter 在会话工厂里固定(启用与否也已编进范围),报告口在钩子里固定。
  const feed = useMemo(() => new NotificationFeed(adapter, previous.current?.idle(), reporter), [adapter, scope, reporter]);
  useEffect(() => {
    const old = previous.current;
    previous.current = feed;
    if (old && old !== feed) old.dispose();
  }, [feed]);
  return feed;
}

/** 顶栏之外的已读事件:只收本账号的(事件不带账号时一律收)。 */
function useReadEvents(channel: NotificationReadChannel, feed: NotificationFeed, active: boolean, accountKey: string): void {
  useEffect(() => {
    if (!active) return undefined;
    return channel.subscribe((event) => {
      if (event.accountKey !== undefined && event.accountKey !== accountKey) return;
      feed.applyReadEvent(event);
    });
  }, [channel, feed, active, accountKey]);
}

export interface ShellNotificationsWiring {
  adapter: EnterpriseShellNotificationsAdapter | undefined;
  idleTimeoutMs: number | undefined;
  channel: NotificationReadChannel;
  /** 会话选项的 `labels`(钩子参数的 `labels` 优先)。 */
  labels: Partial<EnterpriseShellSessionLabels> | undefined;
  /** 会话的全部已读(在途合并 + `all` 已读事件);铃铛的「全部已读」走它,不直接调 adapter。`joined` = 并入了别人发起的那一次。 */
  markAllRead: (accountKey?: string) => { run: Promise<void>; joined: boolean };
  /** 身份存储最近用的界面语言(钩子没给 `locale` 时的缺省)。 */
  currentLocale: () => string | null;
  /** 会话标记:请求发出后它变了(登出 / 被踢出 / 换人),迟到的结果不报告。 */
  sessionMark: () => string;
}

/**
 * 通知中心数据与乐观忽略。只在顶栏组件里调用:加载态翻转只重画顶栏,不牵动外壳与页面。
 * 首拉排到浏览器空闲之后 —— 角标不影响首屏。换人(`accountKey`)或开关权限时清空重拉,
 * 上一个范围的数据绝不落进新范围。分页接法见 `EnterpriseShellNotificationsAdapter.loadPage`。
 * 失败的缺省提示与宿主回调见 `EnterpriseShellNotificationsOptions`(第 4 个参数)。
 */
export function createUseShellNotifications({ adapter, idleTimeoutMs, channel, labels, markAllRead, currentLocale, sessionMark }: ShellNotificationsWiring) {
  const session: ReporterSession = { labels, currentLocale, sessionMark };
  return function useShellNotifications(enabled: boolean, viewAllHref: string, accountKey: string, options?: EnterpriseShellNotificationsOptions): EnterpriseShellNotificationsState | undefined {
    const active = enabled && adapter !== undefined;
    const scope = useScope(active, accountKey);
    const reporter = useReporter(session, options);
    const feed = useFeed(adapter ?? NO_NOTIFICATIONS, scope, reporter);
    const state = useSyncExternalStore(feed.subscribe, feed.getState, feed.getState);
    useEffect(() => {
      if (!active) return undefined;
      return scheduleWhenIdle(() => void feed.start(), idleTimeoutMs);
    }, [active, feed]);
    useReadEvents(channel, feed, active, accountKey);
    const actions = useFeedActions(feed, adapter?.markRead !== undefined, accountKey, markAllRead);
    return useMemo(() => {
      if (!active) return undefined;
      const { loadNext, ...handlers } = actions;
      return {
      items: state.items,
      loading: state.loading,
      error: state.error,
      unreadCount: state.unreadCount,
      viewAllHref,
      ...handlers,
      loadMore: { hasMore: state.nextCursor !== null, loading: state.loadingMore, failed: state.loadMoreFailed, pagesLoaded: state.pagesLoaded, onLoadMore: loadNext },
      };
    }, [active, actions, state, viewAllHref]);
  };
}

/** 铃铛的「全部已读」:失败只在铃铛自己发起时报告(并入通知页在途那一次时由页面提示);Promise 不 reject。 */
function dismissAllVia(feed: NotificationFeed, markAllRead: ShellNotificationsWiring["markAllRead"], accountKey: string): Promise<void> {
  const startedAt = feed.stamp();
  const { run, joined } = markAllRead(accountKey);
  return run.catch((cause: unknown) => { if (!joined) feed.reportFailure("dismissAll", cause, startedAt); });
}

/**
 * 动作只随 feed(即通知范围)换引用:页面拿 `refresh` / `loadMore` 当 effect 依赖不会随每次状态变化重跑。
 * 「全部已读」走会话的 `markAllNotificationsRead`:与通知页同一次在途合并,发 `{ all: true }` 事件(本铃铛据此清空 /
 * 落定,通知页等订阅方据此同步);失败时铃铛撤回,见 `dismissAllVia`。
 */
function useFeedActions(feed: NotificationFeed, canMarkRead: boolean, accountKey: string, markAllRead: ShellNotificationsWiring["markAllRead"]) {
  return useMemo(() => ({
    onOpen: () => void feed.refresh(),
    onItemOpen: canMarkRead ? (id: string) => void feed.markRead(id) : undefined,
    onDismiss: (id: string) => feed.dismiss(id),
    onDismissAll: () => dismissAllVia(feed, markAllRead, accountKey),
    loadNext: () => feed.loadMore(),
    refresh: () => feed.refresh(),
  }), [feed, canMarkRead, accountKey, markAllRead]);
}

const NO_NOTIFICATIONS: EnterpriseShellNotificationsAdapter = {
  load: async () => [],
  dismiss: async () => undefined,
  dismissAll: async () => undefined,
};

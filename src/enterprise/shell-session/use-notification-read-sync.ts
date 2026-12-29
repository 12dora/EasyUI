"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { invalidateAsyncData } from "../../data/async-data-cache";
import {
  applyNotificationReadEvent,
  EMPTY_NOTIFICATION_READ_SYNC_STATE,
  notificationReadPendingIds,
  pruneNotificationReadState,
  type NotificationReadSyncState,
} from "./notification-read-sync";
import type { EnterpriseShellNotificationReadEvent } from "./types";

export interface NotificationReadSyncOptions<T> {
  /** 条目 id(与 `markNotificationRead` 的 id 一致)。 */
  getId: (item: T) => string;
  /** 当前账号(与 `markNotificationRead` / `markAllNotificationsRead` 的 `accountKey` 一致);别的账号的事件不理,换账号清空。 */
  accountKey: string;
  /** 已读事件订阅,传 `session.subscribeNotificationRead`(用 `session.useNotificationReadSync` 时已绑好)。 */
  subscribe: (listener: (event: EnterpriseShellNotificationReadEvent) => void) => () => void;
  /** `failure` 后以服务端为准立即重取(如 `useAsyncData` 的 `reload`)。 */
  reload?: () => void;
  /** 列表在 `useAsyncData` 里的键:`success` 后 `invalidateAsyncData(cacheKey)`。 */
  cacheKey?: string;
  /** 不用 `useAsyncData` 时的作废回调(给了 `cacheKey` 时不调用)。 */
  onInvalidate?: () => void;
}

export interface NotificationReadSyncResult<T> {
  /** 去掉藏起条目后的列表(`items` 为空时返回空数组)。 */
  items: T[];
  hidden: ReadonlySet<string>;
  /** 已藏起、接口还在途的 id(单条 + 在途「全部已读」的这一批)。 */
  pendingIds: ReadonlySet<string>;
}

interface AccountState {
  accountKey: string;
  state: NotificationReadSyncState;
}

/** 读当前账号的状态;换了账号视为空(上一个账号的藏起不带过来)。 */
function stateFor(snapshot: AccountState, accountKey: string): NotificationReadSyncState {
  return snapshot.accountKey === accountKey ? snapshot.state : EMPTY_NOTIFICATION_READ_SYNC_STATE;
}

/**
 * 自己取数的通知列表与顶栏铃铛同步:订阅外壳会话的已读事件(本页的单条 / 全部已读与铃铛的都会发),
 * `start` 乐观藏起,`success` 保持藏起并作废缓存,`failure` 撤回并重取;列表重取后修剪已不在列表里的藏起 id。
 * 页面的单条 / 全部已读直接调 `session.markNotificationRead` / `markAllNotificationsRead` 并吞掉 reject(失败由事件撤回)。
 * 铃铛自己(`useShellNotifications`)与展示组件 `EnterpriseNotificationCenter` 不用它。
 */
export function useNotificationReadSync<T>(items: readonly T[] | null | undefined, options: NotificationReadSyncOptions<T>): NotificationReadSyncResult<T> {
  const { accountKey, subscribe, cacheKey } = options;
  const ref = useRef<AccountState>({ accountKey, state: EMPTY_NOTIFICATION_READ_SYNC_STATE });
  const [snapshot, setSnapshot] = useState<AccountState>(ref.current);
  // 回调与 getId 走最新引用(渲染期写入,宿主传内联函数也不会让过滤结果每帧换新数组)。
  const latest = useRef({ items, options });
  latest.current = { items, options };

  const commit = (next: NotificationReadSyncState) => {
    if (ref.current.accountKey === accountKey && ref.current.state === next) return;
    ref.current = { accountKey, state: next };
    setSnapshot(ref.current);
  };

  useEffect(() => {
    const onEvent = (event: EnterpriseShellNotificationReadEvent) => {
      const { items: listed, options: current } = latest.current;
      const listedIds = (listed ?? []).map(current.getId);
      const next = applyNotificationReadEvent(stateFor(ref.current, accountKey), event, accountKey, listedIds);
      commit(next.state);
      if (next.effect === "invalidate") {
        if (cacheKey !== undefined) invalidateAsyncData(cacheKey);
        else current.onInvalidate?.();
      }
      if (next.effect === "reload") current.reload?.();
    };
    // commit 只读 ref 与 accountKey,随 accountKey 重订即可;回调与列表从 latest 取最新值。
    return subscribe(onEvent);
  }, [accountKey, subscribe, cacheKey]);

  useEffect(() => {
    if (!items) return;
    commit(pruneNotificationReadState(stateFor(ref.current, accountKey), items.map(latest.current.options.getId)));
  }, [items, accountKey]);

  const state = stateFor(snapshot, accountKey);
  const visible = useMemo(() => (items ?? []).filter((item) => !state.hidden.has(latest.current.options.getId(item))), [items, state.hidden]);
  const pendingIds = useMemo(() => notificationReadPendingIds(state), [state]);
  return { items: visible, hidden: state.hidden, pendingIds };
}

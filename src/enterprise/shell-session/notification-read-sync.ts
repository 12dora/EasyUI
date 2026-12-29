/**
 * 自己取数的通知列表(通知页、收件箱)跟着外壳会话的已读事件藏起 / 撤回条目。纯逻辑,不依赖 React;
 * React 入口见 `useNotificationReadSync`。顶栏铃铛有自己的墓碑(`notification-feed.ts`),不走这里。
 */

import type { EnterpriseShellNotificationReadEvent } from "./types";

/**
 * 列表按已读事件藏起的条目。
 * `pending` = 单条在途(已 `start`、未落定);`batch` = 在途「全部已读」开始时列表里尚未藏起的那一批(失败时只撤回它们)。
 */
export interface NotificationReadSyncState {
  readonly hidden: ReadonlySet<string>;
  readonly pending: ReadonlySet<string>;
  readonly batch: readonly string[];
}

/** 事件落地后列表要做的事:`invalidate` 让缓存作废后台重取,`reload` 以服务端为准立即重取。 */
export type NotificationReadSyncEffect = "none" | "invalidate" | "reload";

export const EMPTY_NOTIFICATION_READ_SYNC_STATE: NotificationReadSyncState = { hidden: new Set(), pending: new Set(), batch: [] };

function without(set: ReadonlySet<string>, ids: readonly string[]): ReadonlySet<string> {
  if (!ids.some((id) => set.has(id))) return set;
  return new Set([...set].filter((id) => !ids.includes(id)));
}

function withIds(set: ReadonlySet<string>, ids: readonly string[]): ReadonlySet<string> {
  if (ids.every((id) => set.has(id))) return set;
  return new Set([...set, ...ids]);
}

/** `start`:单条藏起并记为在途;全部只藏列表里尚未藏起的(单条在途的那条不进这批,批量失败时不会被一起撤回)。 */
function started(state: NotificationReadSyncState, event: EnterpriseShellNotificationReadEvent, listedIds: readonly string[]): NotificationReadSyncState {
  if (event.all) {
    const batch = listedIds.filter((id) => !state.hidden.has(id));
    return { hidden: withIds(state.hidden, batch), pending: state.pending, batch };
  }
  if (!event.id) return state;
  return { hidden: withIds(state.hidden, [event.id]), pending: withIds(state.pending, [event.id]), batch: state.batch };
}

/** `success`:保持藏起,只结束在途记录。 */
function succeeded(state: NotificationReadSyncState, event: EnterpriseShellNotificationReadEvent): NotificationReadSyncState {
  if (event.all) return state.batch.length === 0 ? state : { ...state, batch: [] };
  if (!event.id) return state;
  const pending = without(state.pending, [event.id]);
  return pending === state.pending ? state : { ...state, pending };
}

/** `failure`:单条撤回那一条;全部只撤回这一批(之前单独藏起、仍在途的照旧藏着)。 */
function failed(state: NotificationReadSyncState, event: EnterpriseShellNotificationReadEvent): NotificationReadSyncState {
  if (event.all) return { hidden: without(state.hidden, state.batch), pending: state.pending, batch: [] };
  if (!event.id) return state;
  return { hidden: without(state.hidden, [event.id]), pending: without(state.pending, [event.id]), batch: state.batch };
}

/**
 * 一条已读事件 → 新的藏起状态与后续动作(纯函数)。只认本账号的事件(不带账号的一律收):
 * `start` 乐观藏起,`success`(缺省)保持藏起并让缓存作废,`failure` 撤回并重取。
 * `listedIds` 是服务端原样列表(未过滤)的 id,「全部已读」开始时据此定下这一批。
 */
export function applyNotificationReadEvent(
  state: NotificationReadSyncState,
  event: EnterpriseShellNotificationReadEvent,
  accountKey: string,
  listedIds: readonly string[],
): { state: NotificationReadSyncState; effect: NotificationReadSyncEffect } {
  if (event.accountKey !== undefined && event.accountKey !== accountKey) return { state, effect: "none" };
  const phase = event.phase ?? "success";
  if (phase === "start") return { state: started(state, event, listedIds), effect: "none" };
  if (phase === "success") return { state: succeeded(state, event), effect: "invalidate" };
  return { state: failed(state, event), effect: "reload" };
}

/**
 * 列表重取后修剪:已落定、且已不在列表里的藏起 id 丢掉(服务端已不再返回,藏着无意义,避免集合越积越多)。
 * 在途的单条与这一批照旧保留 —— 落定前列表可能还没反映已读。
 */
export function pruneNotificationReadState(state: NotificationReadSyncState, listedIds: readonly string[]): NotificationReadSyncState {
  const keep = new Set([...listedIds, ...state.pending, ...state.batch]);
  const stale = [...state.hidden].filter((id) => !keep.has(id));
  if (stale.length === 0) return state;
  return { ...state, hidden: without(state.hidden, stale) };
}

/** 在途的藏起 id:单条在途 + 在途「全部已读」的这一批(可据此禁用对应行的操作)。 */
export function notificationReadPendingIds(state: NotificationReadSyncState): ReadonlySet<string> {
  if (state.batch.length === 0) return state.pending;
  return new Set([...state.pending, ...state.batch]);
}

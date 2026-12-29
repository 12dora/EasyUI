"use client";

import type { MouseEvent, ReactNode } from "react";

import { uiLocaleOf } from "../label-locale";
import type { MotionProp } from "../motion-policy";
import { renderRouterLink } from "../router";
import { AsyncStateTransition } from "../primitives/async-state-transition";
import { Button } from "../primitives/button";
import { EmptyState } from "../primitives/empty-state";
import { ExitCollapse } from "../primitives/exit-collapse";
import { usePresenceList } from "../primitives/use-presence-list";
import { InlineNotice } from "../primitives/inline-notice";
import { LoadMore, type LoadMoreFooterProps } from "../primitives/load-more";
import { PageHeader } from "../primitives/page-header";
import type { EnterpriseLinkRenderer, EnterpriseNotification } from "./models";
import { RelativeTimestamp } from "./relative-time";
import { EnterpriseNotificationListSkeleton } from "./surface-helpers";

export interface EnterpriseNotificationListLabels {
  title: string;
  empty: string;
  loadFailed: string;
  retry: string;
  refresh: string;
  readAll: string;
  markRead: string;
  /** 未读状态的读屏文案（视觉隐藏）；缺省不输出。 */
  unread?: string;
}

export interface EnterpriseNotificationListProps {
  labels: EnterpriseNotificationListLabels;
  items: readonly EnterpriseNotification[];
  loading: boolean;
  error: boolean;
  /** 相对时间的语言；缺省跟随运行时。 */
  locale?: string;
  /** 单个列表的链接渲染覆盖；缺省 `RouterLink`（EasyRouterProvider 的 Link，没挂时原生 <a>）。 */
  renderLink?: EnterpriseLinkRenderer;
  onRefresh: () => void | Promise<void>;
  onRead: (id: string) => void | Promise<void>;
  /** 不传则不显示「全部已读」。 */
  onReadAll?: () => void | Promise<void>;
  /**
   * 行退场动效覆盖:宿主从 `items` 里删掉的通知(删除、只看未读时被读掉)先收起再移除,
   * 其余行随之上移、不跳动。缺省跟随 MotionPolicy;`"none"` 立即移除。
   */
  motion?: MotionProp;
  /** 分页:给了就在列表底部显示 `LoadMore`(如 `useShellNotifications` 返回的 `loadMore`)。 */
  loadMore?: EnterpriseNotificationLoadMore;
  /**
   * 缺省 `notification-list`;子部件为 `${testId}-refresh|read-all|async-state|skeleton|empty|row|link|mark-read|time|load-more`(LoadMore 子部件再加后缀)。
   */
  testId?: string;
}

/** 通知列表 / 通知中心底部的「加载更多」:LoadMore 的属性去掉由列表给出的条数、语言与 testId。 */
export type EnterpriseNotificationLoadMore = Omit<LoadMoreFooterProps, "loaded" | "locale" | "testId">;

/** 列表底部的 LoadMore;列表失败且无条目时不出。 */
export function NotificationLoadMore({ loadMore, loaded, locale, testId }: { loadMore?: EnterpriseNotificationLoadMore; loaded: number; locale?: string; testId: string }) {
  if (!loadMore) return null;
  return <LoadMore {...loadMore} loaded={loaded} locale={locale ? uiLocaleOf(locale) : undefined} testId={`${testId}-load-more`} />;
}

/** 显式 unread 优先；否则以 readAt 是否为空判断。 */
export function isNotificationUnread(item: EnterpriseNotification): boolean {
  return item.unread ?? !item.readAt;
}

// 缺省走 RouterLink(EasyRouterProvider 的 Link,没挂时原生 <a>)。
const defaultRenderLink: EnterpriseLinkRenderer = (args) => renderRouterLink(args);

function RowBody({ item, locale, testId }: { item: EnterpriseNotification; locale?: string; testId: string }) {
  return (
    <>
      <p className="text-body font-medium text-ink" data-part="title">{item.title}</p>
      {item.detail ? (
        <p data-part="detail" className={`mt-1 line-clamp-2 text-caption ${item.urgent ? "text-[rgb(var(--signal-ink))]" : "text-ink-soft"}`}>
          {item.detail}
        </p>
      ) : null}
      <RelativeTimestamp
        value={item.createdAt}
        absoluteLabel={item.createdAtLabel}
        locale={locale}
        className="mt-1 block text-caption text-ink-faint"
        testId={`${testId}-time`}
      />
    </>
  );
}

interface RowProps {
  item: EnterpriseNotification;
  locale?: string;
  markRead: string;
  unreadLabel?: string;
  renderLink: EnterpriseLinkRenderer;
  onRead: (id: string) => void | Promise<void>;
  testId: string;
}

/** 有 href 的整行可点（未读时点开即标为已读，再交给宿主导航）；「标记已读」阻止冒泡，不触发跳转。 */
function Row({ item, locale, markRead, unreadLabel, renderLink, onRead, testId }: RowProps) {
  const unread = isNotificationUnread(item);
  const body: ReactNode = (
    <>
      {unread && unreadLabel ? <span className="sr-only" data-part="unread-label">{unreadLabel}</span> : null}
      <RowBody item={item} locale={locale} testId={testId} />
    </>
  );
  const contentClass = "min-w-0 flex-1";
  const onMarkRead = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    event.preventDefault();
    void onRead(item.id);
  };
  return (
    <div className="flex items-start gap-3 p-4" data-part="row" data-unread={unread ? "true" : undefined} data-test-id={`${testId}-row`}>
      <span
        aria-hidden="true"
        data-part="unread-dot"
        className={`mt-1.5 size-2 shrink-0 rounded-full ${unread ? "bg-action" : "bg-transparent"}`}
      />
      {item.href ? (
        renderLink({
          href: item.href,
          className: `${contentClass} hover:opacity-80`,
          testId: `${testId}-link`,
          onClick: unread ? () => void onRead(item.id) : undefined,
          children: body,
        })
      ) : (
        <div className={contentClass} data-part="content">{body}</div>
      )}
      {unread ? (
        <Button variant="ghost" size="sm" onClick={onMarkRead} testId={`${testId}-mark-read`}>
          {markRead}
        </Button>
      ) : null}
    </div>
  );
}

function listState(loading: boolean, count: number): "loading" | "empty" | "ready" {
  if (count > 0) return "ready";
  return loading ? "loading" : "empty";
}

interface HeaderActionsProps {
  labels: EnterpriseNotificationListLabels;
  refreshing: boolean;
  showReadAll: boolean;
  onRefresh: () => void | Promise<void>;
  onReadAll?: () => void | Promise<void>;
  testId: string;
}

function HeaderActions({ labels, refreshing, showReadAll, onRefresh, onReadAll, testId }: HeaderActionsProps) {
  return (
    <div className="flex gap-2" data-part="actions">
      <Button variant="ghost" size="sm" busy={refreshing} onClick={() => void onRefresh()} testId={`${testId}-refresh`}>
        {labels.refresh}
      </Button>
      {showReadAll ? (
        <Button variant="secondary" size="sm" onClick={() => void onReadAll?.()} testId={`${testId}-read-all`}>
          {labels.readAll}
        </Button>
      ) : null}
    </div>
  );
}

interface ListBodyProps {
  state: "loading" | "empty" | "ready";
  items: readonly EnterpriseNotification[];
  labels: EnterpriseNotificationListLabels;
  locale?: string;
  renderLink: EnterpriseLinkRenderer;
  onRead: (id: string) => void | Promise<void>;
  motion?: MotionProp;
  testId: string;
}

const notificationKey = (item: EnterpriseNotification) => item.id;

/** 一行一块:分隔线挂在外层(退场时变透明,收起到 0 高时不留 1px 线),收起交给 ExitCollapse。 */
function ReadyRows({ items, labels, locale, renderLink, onRead, motion, testId }: Omit<ListBodyProps, "state">) {
  const entries = usePresenceList(items, notificationKey, { motion });
  return (
    <div className="divide-y divide-hairline" data-part="rows">
      {entries.map(({ key, item, exiting, onExited }) => (
        <div key={key} className="data-[exiting=true]:border-transparent" data-part="row-presence" data-exiting={exiting ? "true" : undefined}>
          <ExitCollapse exiting={exiting} onExited={onExited} motion={motion}>
            <Row item={item} locale={locale} markRead={labels.markRead} unreadLabel={labels.unread} renderLink={renderLink} onRead={onRead} testId={testId} />
          </ExitCollapse>
        </div>
      ))}
    </div>
  );
}

function ListBody({ state, items, labels, locale, renderLink, onRead, motion, testId }: ListBodyProps) {
  return (
    <div className="rounded-[var(--radius-surface)] border border-hairline bg-paper" data-part="list">
      <AsyncStateTransition
        state={state}
        minHeight={180}
        testId={`${testId}-async-state`}
        loading={<EnterpriseNotificationListSkeleton rows={3} testId={`${testId}-skeleton`} />}
        empty={<EmptyState size="compact" title={labels.empty} testId={`${testId}-empty`} />}
        ready={<ReadyRows items={items} labels={labels} locale={locale} renderLink={renderLink} onRead={onRead} motion={motion} testId={testId} />}
      />
    </div>
  );
}

/** 通知列表：页头只放「刷新」与「全部已读」；「重试」只在加载失败的提示条里出现。 */
export function EnterpriseNotificationList({
  labels,
  items,
  loading,
  error,
  locale,
  renderLink = defaultRenderLink,
  onRefresh,
  onRead,
  onReadAll,
  motion,
  loadMore,
  testId = "notification-list",
}: EnterpriseNotificationListProps) {
  const state = listState(loading, items.length);
  const actions = (
    <HeaderActions
      labels={labels}
      refreshing={loading}
      showReadAll={Boolean(onReadAll) && items.some(isNotificationUnread)}
      onRefresh={onRefresh}
      onReadAll={onReadAll}
      testId={testId}
    />
  );
  return (
    <section data-test-id={testId} data-part="notification-list">
      <PageHeader spaced title={labels.title} actions={actions} />
      {error ? (
        <InlineNotice tone="error" className="mb-4" message={labels.loadFailed} actionLabel={labels.retry} onAction={() => void onRefresh()} />
      ) : null}
      {error && items.length === 0 ? null : (
        <>
          <ListBody state={state} items={items} labels={labels} locale={locale} renderLink={renderLink} onRead={onRead} motion={motion} testId={testId} />
          <NotificationLoadMore loadMore={loadMore} loaded={items.length} locale={locale} testId={testId} />
        </>
      )}
    </section>
  );
}

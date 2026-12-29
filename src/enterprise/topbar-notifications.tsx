"use client";

import { ExitCollapse } from "../primitives/exit-collapse";
import { PopoverSurface } from "../primitives/popover-surface";
import { Skeleton } from "../primitives/skeleton";
import { usePresenceList } from "../primitives/use-presence-list";
import { Icon } from "../icons/icon";
import type { EnterpriseLinkRenderer, EnterpriseLocale, EnterpriseNotification, EnterpriseShellLabels } from "./models";
import { NotificationLoadMore, type EnterpriseNotificationLoadMore } from "./notification-list";
import { RelativeTimestamp } from "./relative-time";
import { useTopbarMenuFocus } from "./topbar-menu-focus";

/** 顶栏铃铛的数据:条目、状态与可选分页。 */
export interface EnterpriseTopbarNotifications {
  items: readonly EnterpriseNotification[];
  loading?: boolean;
  error?: boolean;
  viewAllHref: string;
  /**
   * Optional unread badge count for cold-load (items may still be empty).
   * When omitted, falls back to items.length (backward compatible).
   */
  unreadCount?: number;
  onOpen?: () => void;
  /** 条目带 href 时点击深链的回调(宿主常在此乐观标记已读)。 */
  onItemOpen?: (id: string) => void;
  onDismiss?: (id: string) => void;
  onDismissAll?: () => void;
  /**
   * 分页:给了就在弹层列表底部显示 `LoadMore`(与 `EnterpriseNotificationList` 同一套接线,
   * 如 `useShellNotifications` 返回的 `loadMore`)。
   * 列表加载失败时不出;条目被忽略至空而仍有下一页时照常出。
   */
  loadMore?: EnterpriseNotificationLoadMore;
}

interface NotificationsActionProps extends EnterpriseTopbarNotifications {
  labels: EnterpriseShellLabels;
  locale?: EnterpriseLocale;
  renderLink: EnterpriseLinkRenderer;
  menuClassName: string;
  open: boolean;
  toggle: () => void;
  testId: string;
}

interface ItemProps {
  item: EnterpriseNotification;
  labels: EnterpriseShellLabels;
  locale?: EnterpriseLocale;
  renderLink: EnterpriseLinkRenderer;
  onItemOpen?: (id: string) => void;
  onDismiss?: (id: string) => void;
  testId: string;
}

function NotificationItem({ item, labels, locale, renderLink, onItemOpen, onDismiss, testId }: ItemProps) {
  return (
    <div className="flex items-start justify-between gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-ink/[0.03]">
      <div className="min-w-0">
        {item.href ? renderLink({ href: item.href, className: "block truncate text-caption text-ink hover:underline", testId: `${testId}-notification-deeplink`, onClick: () => onItemOpen?.(item.id), children: item.title }) : <div className="truncate text-caption text-ink">{item.title}</div>}
        {item.detail ? <div className={`mt-0.5 text-caption ${item.urgent ? "text-[rgb(var(--signal-ink))]" : "text-ink-faint"}`}>{item.detail}</div> : null}
        <RelativeTimestamp value={item.createdAt} absoluteLabel={item.createdAtLabel} locale={locale} className="mt-0.5 block text-caption text-ink-faint" testId={`${testId}-notification-time`} />
      </div>
      {onDismiss ? <button type="button" onClick={() => onDismiss(item.id)} aria-label={labels.notificationsDismiss} title={labels.notificationsDismiss} className="shrink-0 rounded p-0.5 text-ink-faint transition-colors hover:text-[rgb(var(--signal-ink))]" data-test-id={`${testId}-notification-dismiss`}>×</button> : null}
    </div>
  );
}

const notificationKey = (item: EnterpriseNotification) => item.id;

/** 条目 / 空态:空态与分页尾部各自独立(条目被忽略至空而 `hasMore` 仍在时,还能继续加载)。 */
function NotificationsItems(props: NotificationsActionProps) {
  const { items, labels, locale, testId } = props;
  // 被忽略的条目先收起再移除(其余条目随之上移);退场项仍在列表里,空态要等它们走完。
  const entries = usePresenceList(items, notificationKey);
  if (!entries.length) return <div className="mt-1 text-caption text-ink-faint">{labels.notificationsEmpty}</div>;
  return (
    <ul className="mt-1" data-test-id={`${testId}-notifications-list`}>
      {entries.map(({ key, item, exiting, onExited }) => (
        <li key={key} data-test-id={`${testId}-notification-item`} data-exiting={exiting ? "true" : undefined} aria-hidden={exiting || undefined}>
          <ExitCollapse exiting={exiting} onExited={onExited} innerClassName="py-0.5">
            <NotificationItem item={item} labels={labels} locale={locale} renderLink={props.renderLink} onItemOpen={props.onItemOpen} onDismiss={props.onDismiss} testId={testId} />
          </ExitCollapse>
        </li>
      ))}
    </ul>
  );
}

/** 列表区:加载中 / 失败 / 条目或空态 + 底部 LoadMore(与条目同一个滚动容器,自动加载的哨兵才观察得到;是否出由 LoadMore 按 hasMore / loaded 决定)。 */
function NotificationsBody(props: NotificationsActionProps) {
  const { items, loading, error, labels, locale, loadMore, testId } = props;
  if (loading && !items.length) return <div className="mt-2" data-test-id={`${testId}-notifications-loading`}><Skeleton lines={1} width="60%" /></div>;
  if (error) return <div className="mt-2 text-caption text-[rgb(var(--signal-ink))]">{labels.notificationsLoadFailed}</div>;
  return (
    <div className="mt-1 max-h-80 overflow-y-auto pr-0.5">
      <NotificationsItems {...props} />
      <NotificationLoadMore loadMore={loadMore} loaded={items.length} locale={locale} testId={`${testId}-notifications`} />
    </div>
  );
}

/**
 * 铃铛:弹层是带列表与「加载更多」按钮的非模态对话框(`role="dialog"`),不是菜单 ——
 * 菜单里不能放 `LoadMore` 这类按钮 + 状态播报;用户 / 语言弹层仍是 `role="menu"`。
 */
export function NotificationsAction(props: NotificationsActionProps) {
  const { items, unreadCount, labels, menuClassName, open, toggle, onDismissAll, renderLink, testId } = props;
  const dialog = useTopbarMenuFocus(open, "dialog");
  // Prefer explicit unreadCount (cold-load badge); fall back to loaded items.
  const badgeCount = typeof unreadCount === "number" ? unreadCount : items.length;
  const badgeLabel = badgeCount > 99 ? "99+" : String(badgeCount);
  return (
    <div className="relative" data-test-id={`${testId}-notifications`}>
      <button ref={dialog.triggerRef} type="button" onClick={toggle} aria-haspopup="dialog" aria-expanded={open} aria-label={labels.notifications} title={labels.notifications} className="easy-hit relative flex h-9 w-9 items-center justify-center text-ink-soft transition-colors hover:text-ink max-sm:h-8 max-sm:w-8">
        <Icon glyph="bell" size={16} />
        {badgeCount > 0 ? <span key={badgeLabel} className="easy-nav-badge-pop absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[rgb(var(--signal))] px-1 text-caption font-semibold leading-none text-paper" data-test-id={`${testId}-notifications-badge`}>{badgeLabel}</span> : null}
      </button>
      {open ? (
        <PopoverSurface ref={dialog.menuRef} role="dialog" aria-label={labels.notifications} tabIndex={-1} className={menuClassName} data-animation="topbar-popover" data-test-id={`${testId}-notifications-menu`}>
          <div className="flex items-center justify-between gap-2"><div className="text-body font-medium text-ink">{labels.notifications}</div>{items.length ? <button type="button" onClick={onDismissAll} className="text-caption text-ink-soft hover:text-[rgb(var(--signal-ink))]" data-test-id={`${testId}-notifications-clear-all`}>{labels.notificationsClearAll}</button> : null}</div>
          <NotificationsBody {...props} />
          {renderLink({ href: props.viewAllHref, className: "mt-2 block text-center text-caption text-ink-soft transition-colors hover:text-ink", testId: `${testId}-notifications-view-all`, children: labels.notificationsViewAll })}
        </PopoverSurface>
      ) : null}
    </div>
  );
}

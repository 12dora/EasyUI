"use client";

import { Button } from "../primitives/button";
import { InlineNotice } from "../primitives/inline-notice";
import { PageHeader } from "../primitives/page-header";
import { AsyncStateTransition } from "../primitives/async-state-transition";
import type { EnterpriseNotification } from "./models";
import { NotificationLoadMore, type EnterpriseNotificationLoadMore } from "./notification-list";
import { RelativeTimestamp } from "./relative-time";
import { EnterpriseNotificationListSkeleton } from "./surface-helpers";

function centerState(loading: boolean, count: number): "loading" | "empty" | "ready" {
  if (count > 0) return "ready";
  return loading ? "loading" : "empty";
}

export function EnterpriseNotificationCenter({
  title,
  description,
  empty,
  loadFailed,
  retry,
  refresh,
  dismiss,
  items,
  loading,
  error,
  locale,
  onReload,
  onDismiss,
  loadMore,
  testId = "notification-center-page",
}: {
  title: string;
  description: string;
  empty: string;
  loadFailed: string;
  /** 页头按钮:失败时显示。 */
  retry: string;
  /** 页头按钮:平时显示。 */
  refresh: string;
  dismiss: string;
  items: readonly EnterpriseNotification[];
  loading: boolean;
  error: boolean;
  /** Drives relative-time wording; hosts that omit it fall back to the runtime locale. */
  locale?: string;
  /** 页头「刷新」与失败时的「重试」都调它。 */
  onReload: () => void | Promise<void>;
  onDismiss: (id: string) => void | Promise<void>;
  /** 分页:给了就在列表底部显示 `LoadMore`(同 `EnterpriseNotificationList`)。 */
  loadMore?: EnterpriseNotificationLoadMore;
  /** 子部件:`${testId}-reload` / `${testId}-async-state` / `${testId}-skeleton` / `${testId}-row` / `${testId}-time` / `${testId}-dismiss` / `${testId}-load-more`。 */
  testId?: string;
}) {
  // Reserve list height with row skeletons while the first page loads.
  // 页头平时是「刷新」;只有失败时换成「重试」,失败提示条不再重复放按钮。
  const state = centerState(loading, items.length);
  // 失败且无数据时整块不渲染，避免提示条下留一个空白边框。
  const hideList = error && items.length === 0;
  const headerAction = (
    <Button variant={error ? "secondary" : "ghost"} size="sm" busy={loading} onClick={() => void onReload()} testId={`${testId}-reload`}>
      {error ? retry : refresh}
    </Button>
  );

  return (
    <section data-test-id={testId}>
      <PageHeader spaced title={title} subtitle={description} actions={headerAction} />
      {error ? (
        <InlineNotice tone="error" className="mb-4" message={loadFailed} />
      ) : null}
      {hideList ? null : (
      <div className="rounded-[var(--radius-surface)] border border-hairline bg-paper">
        <AsyncStateTransition
          state={state}
          minHeight={180}
          testId={`${testId}-async-state`}
          loading={<EnterpriseNotificationListSkeleton rows={3} testId={`${testId}-skeleton`} />}
          empty={<p className="p-8 text-center text-body text-ink-faint">{empty}</p>}
          ready={
            <div className="divide-y divide-hairline">
              {items.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-4 p-4" data-test-id={`${testId}-row`}>
                  <div className="min-w-0">
                    <p className="text-body font-medium text-ink">{item.title}</p>
                    <p className={`mt-1 text-caption ${item.urgent ? "text-[rgb(var(--signal-ink))]" : "text-ink-soft"}`}>{item.detail}</p>
                    <RelativeTimestamp
                      value={item.createdAt}
                      absoluteLabel={item.createdAtLabel}
                      locale={locale}
                      className="mt-1 block text-caption text-ink-faint"
                      testId={`${testId}-time`}
                    />
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => void onDismiss(item.id)} testId={`${testId}-dismiss`}>
                    {dismiss}
                  </Button>
                </div>
              ))}
            </div>
          }
        />
      </div>
      )}
      {hideList ? null : <NotificationLoadMore loadMore={loadMore} loaded={items.length} locale={locale} testId={testId} />}
    </section>
  );
}

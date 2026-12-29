"use client";

import type { ReactNode } from "react";
import { Button } from "../primitives/button";
import { Card } from "../primitives/card-root";
import { useCardLayout } from "../primitives/card-context";
import { EmptyState } from "../primitives/empty-state";
import { EmptyIllustration } from "../primitives/illustrations";
import { InlineNotice } from "../primitives/inline-notice";
import { PageHeader } from "../primitives/page-header";
import { EnterpriseSettingsBody } from "./settings-body";
// Re-export for enterprise consumers that only import surface helpers.
export { AsyncStateTransition, type AsyncSurfaceState } from "../primitives/async-state-transition";

const shimmerClass = "animate-shimmer rounded-[calc(var(--radius-control)+1px)] bg-ink/[0.06]";

/** 骨架的表面:与它替代的内容同层 —— 已在卡片里(设置页卡片顶部页签下的面板)时不再套一张卡。 */
function SkeletonSurface({ children }: { children: ReactNode }) {
  const { inCard } = useCardLayout();
  if (inCard) return <div className="ui-stack">{children}</div>;
  return <Card>{children}</Card>;
}

/**
 * Authorization denial as a page state.
 * Toast mode and route gates share this surface: no toast, no redirect.
 *
 * Route-specific actions take precedence. If a localized settings route omits
 * one, the shared fallback resolves two levels up to its locale workbench.
 */
export function EnterprisePermissionDeniedState({
  title,
  description,
  actions,
  defaultActionLabel,
  defaultActionHref = "../../app",
  testId = "permission-denied",
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  defaultActionLabel?: ReactNode;
  /** Override when the host's workbench is not two levels above its settings route. */
  defaultActionHref?: string;
  /** 缺省 `permission-denied`;缺省动作为 `${testId}-default-action`。 */
  testId?: string;
}) {
  // 缺省动作是按钮样式的链接(Button href → RouterLink:有 EasyRouterProvider 走宿主 Link,否则原生 <a>)。
  const safeActions = actions ?? (
    <Button href={defaultActionHref} variant="outline" testId={`${testId}-default-action`}>
      {defaultActionLabel ?? title}
    </Button>
  );
  return (
    <EmptyState
      kind="empty"
      size="page"
      illustration={<EmptyIllustration kind="locked" />}
      title={title}
      description={description}
      actions={safeActions}
      testId={testId}
    />
  );
}

/**
 * A denied settings route is still that route.
 *
 * `EnterpriseSettingsPageFrame` no longer paints a parent heading, so the leaf
 * surface owns the page's only H1 — and it has to own it in every state. Each
 * surface therefore renders this instead of returning a bare notice: the header
 * sits outside the permission-dependent body, so a denied page still has exactly
 * one H1 and still tells the user which page they are looking at.
 *
 * Hosts that own a settings route themselves (the general settings page, for
 * example) render it directly:
 *
 * ```tsx
 * <EnterprisePermissionDeniedPage
 *   title={t.generalSettings.title}
 *   description={t.generalSettings.description}
 *   message={t.common.permissionDenied}
 *   testId="general-settings-page"
 * />
 * ```
 */
export interface EnterprisePermissionDeniedPageProps {
  /** Page heading — kept outside the gate so the route always has exactly one H1. */
  title: ReactNode;
  /** Optional sub-heading under the title. */
  description?: ReactNode;
  /** Why the page is unavailable, in the user's own words. */
  message: ReactNode;
  /** `inline` (default) paints an `InlineNotice`; `toast` paints a page-sized empty state. */
  feedbackMode?: "inline" | "toast";
  /** `data-test-id` of the section wrapper (default `permission-denied-page`); the denial notice / state is `${testId}-denied`. */
  testId?: string;
  /** Hosts that paint the heading themselves pass `false` (access settings). */
  showHeader?: boolean;
  /** 分区页签条,进页头 `tabs`:无权限时页签条仍在,不因换成拒绝态而消失再出现。 */
  headerTabs?: ReactNode;
  /** Longer explanation shown under `message` in `toast` mode. */
  messageDetail?: ReactNode;
  /** Route-specific action; omitted, a safe navigation fallback is rendered. */
  actions?: ReactNode;
  /** Label of that navigation fallback. */
  defaultActionLabel?: ReactNode;
  /** `data-enterprise-surface` marker, for host-side styling and end-to-end tests. */
  surface?: string;
}

export function EnterprisePermissionDeniedPage({
  title,
  description,
  message,
  feedbackMode = "inline",
  testId = "permission-denied-page",
  showHeader = true,
  headerTabs,
  messageDetail,
  actions,
  defaultActionLabel,
  surface,
}: EnterprisePermissionDeniedPageProps) {
  return (
    <section data-test-id={testId} data-enterprise-surface={surface}>
      {showHeader ? <PageHeader spaced title={title} subtitle={description} tabs={headerTabs} /> : null}
      {feedbackMode === "toast" ? (
        <EnterprisePermissionDeniedState
          title={message}
          description={messageDetail}
          actions={actions}
          defaultActionLabel={defaultActionLabel}
          testId={`${testId}-denied`}
        />
      ) : (
        <EnterpriseSettingsBody>
          <InlineNotice tone="error" message={message} testId={`${testId}-denied`} />
        </EnterpriseSettingsBody>
      )}
    </section>
  );
}

/** Login-card skeleton: matches `EnterpriseCredentialLoginSurface` min-h-[80dvh]. */
export function EnterpriseLoginSurfaceSkeleton({
  testId = "login-surface-skeleton",
}: {
  testId?: string;
}) {
  return (
    <div
      className="flex min-h-[80dvh] items-center justify-center px-4 py-16"
      aria-busy="true"
      data-test-id={testId}
    >
      <div className="ui-stack-lg w-full max-w-sm">
        <div className="flex flex-col items-center gap-2">
          <div className={`${shimmerClass} h-7 w-32`} />
        </div>
        <Card size="lg">
          <div className="ui-stack">
            <div className={`${shimmerClass} h-10 w-full`} />
            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-hairline" />
              <div className={`${shimmerClass} h-2.5 w-20`} />
              <div className="h-px flex-1 bg-hairline" />
            </div>
            <div className="space-y-2">
              <div className={`${shimmerClass} h-3 w-16`} />
              <div className={`${shimmerClass} h-8 w-full`} />
            </div>
            <div className="space-y-2">
              <div className={`${shimmerClass} h-3 w-16`} />
              <div className={`${shimmerClass} h-8 w-full`} />
            </div>
            <div className={`${shimmerClass} h-10 w-full`} />
          </div>
        </Card>
      </div>
    </div>
  );
}

/** Notification list row skeletons. */
export function EnterpriseNotificationListSkeleton({ rows = 3, testId = "notification-list-skeleton" }: { rows?: number; testId?: string }) {
  return (
    <div className="min-h-45" aria-busy="true" data-test-id={testId}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-start justify-between gap-4 border-b border-hairline p-4 last:border-b-0">
          <div className="min-w-0 flex-1 space-y-2">
            <div className={`${shimmerClass} h-3.5 w-2/5 max-w-50`} />
            <div className={`${shimmerClass} h-3 w-4/5 max-w-80`} />
            <div className={`${shimmerClass} h-2.5 w-16`} />
          </div>
          <div className={`${shimmerClass} h-7 w-14 shrink-0`} />
        </div>
      ))}
    </div>
  );
}

/** Two-column settings form skeleton (identity / footer):same Card surface as the form it stands in for. */
export function EnterpriseSettingsFormSkeleton({
  testId = "settings-form-skeleton",
  rows = 4,
}: {
  testId?: string;
  rows?: number;
}) {
  return (
    <div aria-busy="true" data-test-id={testId}>
      <SkeletonSurface>
        <div className="ui-stack min-h-47">
          <div className="space-y-2">
            <div className={`${shimmerClass} h-4 w-40`} />
            <div className={`${shimmerClass} h-3 w-64 max-w-full`} />
          </div>
          <div className="grid gap-4 ws-sm:grid-cols-2">
            {Array.from({ length: rows }, (_, index) => (
              <div key={index} className="space-y-2">
                <div className={`${shimmerClass} h-3 w-24`} />
                <div className={`${shimmerClass} h-8 w-full`} />
              </div>
            ))}
          </div>
          <div className="flex justify-end">
            <div className={`${shimmerClass} h-8 w-24`} />
          </div>
        </div>
      </SkeletonSurface>
    </div>
  );
}

/** Authorization workspace card/table skeleton. */
export function EnterpriseAuthorizationWorkspaceSkeleton({
  testId = "authorization-workspace-skeleton",
}: {
  testId?: string;
}) {
  return (
    <div className="ui-stack min-h-80" aria-busy="true" data-test-id={testId}>
      <SkeletonSurface>
        <div className={`${shimmerClass} h-4 w-36`} />
        <div className="grid gap-3 ws-sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex items-center justify-between gap-3">
              <div className={`${shimmerClass} h-3 w-20 shrink-0`} />
              <div className={`${shimmerClass} h-3 w-28`} />
            </div>
          ))}
        </div>
      </SkeletonSurface>
      <div className="overflow-hidden rounded-md border border-hairline">
        <div className="border-b border-hairline bg-paper-subtle px-3 py-2">
          <div className="grid grid-cols-4 gap-3">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className={`${shimmerClass} h-3`} />
            ))}
          </div>
        </div>
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="grid grid-cols-4 gap-3 border-b border-hairline-soft px-3 py-3 last:border-b-0">
            {Array.from({ length: 4 }, (_, col) => (
              <div key={col} className={`${shimmerClass} h-3.5`} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// Async loading↔ready crossfades use `AsyncStateTransition`
// (`../primitives/async-state-transition`) — do not reintroduce a local motion path.

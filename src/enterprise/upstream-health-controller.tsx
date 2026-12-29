"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "../toast";
import { EnterpriseUpstreamHealth, type UpstreamHealthLabels } from "./settings-surfaces";
import type { EnterpriseIntegrationCard } from "./models";
import { relativeTime } from "./relative-time";
import { useVisiblePolling } from "./use-visible-polling";
import { EnterprisePermissionDeniedPage } from "./surface-helpers";

export interface EnterpriseUpstreamHealthItem { dependency: string; displayName: string; status: string; checkedAt: string | null; summary: string; errorSummary: string; summaryCode?: string; summaryParams?: Record<string, string | number | boolean>; supported?: boolean; }
export interface EnterpriseUpstreamHealthAdapter { load(): Promise<readonly EnterpriseUpstreamHealthItem[]>; runChecks(): Promise<readonly EnterpriseUpstreamHealthItem[]>; }
export interface EnterpriseUpstreamHealthControllerLabels extends UpstreamHealthLabels {
  loadFailed: string; checkSucceeded: string; checkFailed: string; permissionDenied: string;
  /** Page-unavailable detail for toast-mode EmptyState. */
  permissionDeniedDetail?: string;
  /** Label for the safe root-navigation fallback when the host omits a route action. */
  permissionDeniedAction?: string;
  checkedAt: (relative: string) => string; checkedAtNever: string;
  status: { healthy: string; warning: string; unhealthy: string; unknown: string };
  dependencyNames: Record<string, string>;
  summaries: { healthy: string; warning: string; unhealthy: string; unknown: string; notChecked: string; notSupported: string; /** `upstream.not_configured`;缺省时退回 `warning`。 */ notConfigured?: string };
}

/** Shared polling, race control, formatting and feedback for upstream monitoring. */
export function EnterpriseUpstreamHealthController({
  adapter,
  labels,
  locale,
  canView,
  canManage,
  pollIntervalMs = 60_000,
  testId = "upstream-health-page",
  feedbackMode = "inline",
  refreshVariant,
  permissionDeniedActions,
  headerTabs,
}: {
  adapter: EnterpriseUpstreamHealthAdapter;
  labels: EnterpriseUpstreamHealthControllerLabels;
  locale: string;
  canView: boolean;
  canManage: boolean;
  pollIntervalMs?: number;
  /** Host-chosen emphasis for the header Refresh action (forwarded to the surface). */
  refreshVariant?: "primary" | "secondary" | "outline";
  /** 缺省 `upstream-health-page`;子部件见 `EnterpriseUpstreamHealth`。 */
  testId?: string;
  /** Default `inline` uses inline feedback; hosts may pass `toast`. */
  feedbackMode?: "inline" | "toast";
  /** Optional route-specific action; omission falls back to safe root navigation. */
  permissionDeniedActions?: ReactNode;
  /**
   * 宿主的分区页签条(通常是 `TabList anchor="header-line"`),放进本面自己的 `PageHeader tabs`:
   * 指示条压在页头底线上,与其它设置页一致;不要在本面上方另画一条页签栏。无权限时同样画在页头里。
   */
  headerTabs?: ReactNode;
}) {
  const toastMode = feedbackMode === "toast";
  const [state, setState] = useState({ loading: true, checking: false, items: [] as readonly EnterpriseUpstreamHealthItem[], loadFailed: false, now: 0 }); const seq = useRef(0); const checking = useRef(false);
  const refresh = useCallback(async (silent = false) => {
    if (!canView || (silent && checking.current)) return;
    const request = ++seq.current;
    if (!silent) setState((current) => ({ ...current, loading: true }));
    try {
      const items = await adapter.load();
      if (request !== seq.current) return;
      setState((current) => ({ ...current, loading: false, items, loadFailed: false, now: Date.now() }));
    } catch {
      if (request !== seq.current) return;
      if (!silent) toast.error(labels.loadFailed);
      // Keep prior items if any; never invent a healthy empty success after failure.
      setState((current) => ({
        ...current,
        loading: false,
        loadFailed: true,
        items: current.items,
        now: Date.now(),
      }));
    }
  }, [adapter, canView, labels.loadFailed]);
  useEffect(() => { if (!canView) return; const initial = window.setTimeout(() => void refresh(), 0); return () => window.clearTimeout(initial); }, [canView, refresh]);
  useVisiblePolling(() => void refresh(true), pollIntervalMs, canView);
  const runChecks = useCallback(async () => { if (!canManage || checking.current) return; checking.current = true; const request = ++seq.current; setState((current) => ({ ...current, checking: true })); try { const items = await adapter.runChecks(); toast.success(labels.checkSucceeded); if (request === seq.current) setState((current) => ({ ...current, checking: false, items, loadFailed: false, now: Date.now() })); } catch { toast.error(labels.checkFailed); if (request === seq.current) setState((current) => ({ ...current, checking: false })); } finally { checking.current = false; } }, [adapter, canManage, labels.checkFailed, labels.checkSucceeded]);
  if (!canView) {
    // Page-state EmptyState (title + detail + home), no toast, no redirect.
    // The page header stays outside the gate so the route keeps exactly one H1.
    return (
      <EnterprisePermissionDeniedPage
        title={labels.title}
        description={labels.description}
        testId={testId}
        headerTabs={headerTabs}
        feedbackMode={feedbackMode}
        message={labels.permissionDenied}
        messageDetail={labels.permissionDeniedDetail}
        actions={permissionDeniedActions}
        defaultActionLabel={labels.permissionDeniedAction}
      />
    );
  }
  const cards: EnterpriseIntegrationCard[] = state.items.map((item) => {
    const status = normalizeStatus(item.status);
    const relative = relativeTime(item.checkedAt, locale, state.now);
    const supported = item.supported !== false;
    return {
      id: item.dependency,
      name: labels.dependencyNames[item.dependency] ?? item.dependency,
      description: localizedSummary(item.summaryCode, supported, labels),
      status: !supported ? "not-configured" : status === "healthy" ? "healthy" : status === "warning" ? "degraded" : status === "unhealthy" ? "offline" : "not-configured",
      statusLabel: !supported ? labels.summaries.notSupported : labels.status[status],
      lastChecked: relative ? labels.checkedAt(relative) : labels.checkedAtNever,
    };
  });
  // Toast mode keeps Refresh permanently visible (not failure-gated).
  const canRefresh = toastMode ? true : canManage;
  const onRefresh = canManage ? runChecks : () => void refresh();
  return (
    <EnterpriseUpstreamHealth
      labels={labels}
      integrations={cards}
      loading={state.loading || state.checking}
      error={state.loadFailed ? labels.loadFailed : null}
      onRefresh={onRefresh}
      canRefresh={canRefresh}
      testId={testId}
      feedbackMode={feedbackMode}
      refreshVariant={refreshVariant}
      headerTabs={headerTabs}
    />
  );
}

function normalizeStatus(value: string): keyof EnterpriseUpstreamHealthControllerLabels["status"] { const status = value.toLowerCase(); return status === "healthy" || status === "warning" || status === "unhealthy" ? status : "unknown"; }
function localizedSummary(code: string | undefined, supported: boolean, labels: EnterpriseUpstreamHealthControllerLabels): string { if (!supported || code === "upstream.not_supported") return labels.summaries.notSupported; if (code === "upstream.healthy") return labels.summaries.healthy; if (code === "upstream.warning") return labels.summaries.warning; if (code === "upstream.unhealthy") return labels.summaries.unhealthy; if (code === "upstream.not_checked") return labels.summaries.notChecked; if (code === "upstream.not_configured") return labels.summaries.notConfigured ?? labels.summaries.warning; return labels.summaries.unknown; }

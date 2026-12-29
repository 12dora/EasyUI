"use client";

import type { EnterpriseTimestampFormatter } from "./format-timestamp";
import type { EnterpriseManifestOverview } from "./authorization-manifest";
import { authorizationDataMissing, useAuthorizationData, useAuthorizationOperations } from "./authorization-workspace-state";
import { AuthorizationInlineFrame, AuthorizationToastFrame, AuthorizationWorkspaceBody } from "./authorization-workspace-sections";

export type { EnterpriseManifestOverview } from "./authorization-manifest";
export { EnterpriseDescriptorKeysTable } from "./authorization-descriptor-keys";

export interface EnterpriseIdentityIntegrationSettings {
  enabled: boolean;
  issuer: string;
  clientId: string;
  redirectUri: string;
  hasClientSecret: boolean;
}

export interface EnterpriseIdentityIntegrationSummary {
  enabled: boolean;
  configured: boolean;
  hasClientSecret: boolean;
}

export interface EnterpriseAuthzStatus {
  easyauth: { configured: boolean; hasCredential: boolean; baseUrl?: string; appKey?: string; authMode?: string; timeoutSeconds?: number };
  principal: { configured?: boolean; mode?: string; headerName?: string; issuer?: string | null; audience?: string | null };
  catalog: { configured?: boolean; activeCount?: number; totalCount?: number };
  snapshots: { configured?: boolean; total?: number; expired?: number; latestFetchedAt?: string | null };
}
export interface EnterpriseConnectionResult { ok: boolean; latencyMs: number; snapshotVersion?: string | null; grantCount?: number | null; error?: { kind: string; message: string } | null; }
export interface EnterprisePermissionCatalogItem { code: string; nameZh: string; nameEn: string; domain: string; resource: string; action: string; supportedScopes: string[]; riskLevel: string; active: boolean; }
export interface EnterprisePermissionSnapshot { userId: string; displayName: string | null; grantCount: number; snapshotVersion: string; roleGroups?: readonly string[] | null; fetchedAt: string; expiresAt: string; expired: boolean; }
export interface EnterpriseCurrentGrant { permissionCode: string; dataScope: "SELF" | "MANAGED_USERS" | "ALL"; source?: string | null; }
export interface EnterpriseDescriptorKey { id: string; name: string; tokenPrefix: string; active: boolean; lastUsedAt: string | null; createdAt: string; }

export interface EnterpriseAuthorizationAdapter {
  loadIdentity(): Promise<EnterpriseIdentityIntegrationSettings | EnterpriseIdentityIntegrationSummary>;
  loadStatus(): Promise<EnterpriseAuthzStatus>;
  testConnection(): Promise<EnterpriseConnectionResult>;
  loadCatalog(): Promise<readonly EnterprisePermissionCatalogItem[]>;
  loadSnapshots(): Promise<readonly EnterprisePermissionSnapshot[]>;
  refreshSnapshot(userId: string): Promise<EnterprisePermissionSnapshot>;
  loadManifest?(): Promise<EnterpriseManifestOverview>;
  loadMyGrants?(): Promise<readonly EnterpriseCurrentGrant[]>;
  loadDescriptorKeys?(): Promise<readonly EnterpriseDescriptorKey[]>;
  createDescriptorKey?(name: string): Promise<{ key: EnterpriseDescriptorKey; token: string }>;
  updateDescriptorKey?(id: string, active: boolean): Promise<EnterpriseDescriptorKey>;
  deleteDescriptorKey?(id: string): Promise<void>;
}

export interface AuthorizationWorkspaceLabels {
  identityTitle: string; identityDescription: string; authorizationTitle: string; authorizationDescription: string;
  enabled: string; disabled: string; configured: string; notConfigured: string; credential: string; clientSecret: string;
  issuer: string; clientId: string; redirectUri: string; endpoint: string; appKey: string; principalMode: string;
  connectionTest: string; testing: string; connectionOk: string; connectionFailed: string;
  catalogTitle: string; catalogDescription: string; permissionCode: string; permissionName: string; scopes: string; risk: string; status: string;
  /**
   * Risk-level values (`riskLevel`): backend sends `"standard"` / `"high"`.
   * Optional — a missing label falls back to the raw value, so hosts that build
   * this catalog by hand keep compiling.
   */
  riskStandard?: string; riskHigh?: string;
  /** 「权限」列的表头:名称与权限代码合成一列,不再各占一列。缺省回落到 permissionCode。 */
  permission?: string;
  /** 用户授权一键刷新:逐个刷新当前列出的用户。缺省回落到 refresh。 */
  refreshAll?: string;
  /** 一键刷新的聚合失败提示(至少一个用户没刷成)。缺省回落到 loadFailed。 */
  refreshFailed?: string;
  snapshotsTitle: string; snapshotsDescription: string; user: string; grants: string; roles: string; fetchedAt: string; refresh: string; live: string; expired: string;
  manifestTitle: string; manifestDescription: string; version: string; capabilities: string; permissions: string;
  loading: string; loadFailed: string; empty: string;
  myGrantsTitle: string; myGrantsDescription: string; scopeSelf: string; scopeManagedUsers: string; scopeAll: string;
  manifestExport: string; descriptorKeysTitle: string; descriptorKeysDescription: string; create: string; cancel: string; close: string; delete: string; disable: string; name: string; confirm: string;
  baseUrlGuide: string; roleGroupSeparator: string; notAvailable: string; manifestFileName: string;
}

export interface EnterpriseAuthorizationWorkspaceProps {
  adapter: EnterpriseAuthorizationAdapter;
  labels: AuthorizationWorkspaceLabels;
  locale: string;
  canManage?: boolean;
  section?: "all" | "identity" | "authorization";
  /** Default `inline` uses the InlineNotice path; hosts may pass `toast`. */
  feedbackMode?: "inline" | "toast";
  /**
   * Optional absolute timestamp formatter. When set, snapshot
   * `fetchedAt` values use this instead of browser-local `toLocaleString`.
   * Prop name for host wiring: `formatTimestamp`.
   */
  formatTimestamp?: EnterpriseTimestampFormatter;
  /**
   * Explicit IANA time zone (e.g. `"Asia/Shanghai"`).
   * Ignored when `formatTimestamp` is provided. Default = browser local.
   */
  timeZone?: string;
  /**
   * 工作区测试标识;子部件为 `${testId}-snapshots` / `-connection-test` / `-descriptor-keys` / `-my-grants` /
   * `-permission-catalog` / `-skeleton` 等。缺省 `enterprise-authorization-workspace`。
   */
  testId?: string;
}

/** Complete shared Authentik + EasyAuth operations surface. All I/O is host-injected. */
export function EnterpriseAuthorizationWorkspace({
  adapter,
  labels,
  locale,
  canManage = true,
  section = "all",
  feedbackMode = "inline",
  formatTimestamp,
  timeZone,
  testId = "enterprise-authorization-workspace",
}: EnterpriseAuthorizationWorkspaceProps) {
  const toastMode = feedbackMode === "toast";
  const data = useAuthorizationData({ adapter, canManage, section, toastMode, loadFailed: labels.loadFailed });
  const ops = useAuthorizationOperations({ adapter, labels, toastMode, setSnapshots: data.setSnapshots });
  // Refresh failure must NOT wipe retained successful sections. `error` alone is not missing data.
  const dataMissing = authorizationDataMissing(section, data.identity, data.status);
  const firstLoad = data.loading && dataMissing;
  const formatOpts = { formatTimestamp, timeZone, empty: labels.notAvailable, locale };
  const onReload = () => void data.reload();
  // When data is still missing, skip body construction (cast would be unsafe).
  const body = dataMissing ? null : (
    <AuthorizationWorkspaceBody adapter={adapter} labels={labels} locale={locale} canManage={canManage} section={section} toastMode={toastMode} formatOpts={formatOpts} data={data} ops={ops} testId={testId} />
  );
  if (toastMode) {
    return <AuthorizationToastFrame labels={labels} loading={data.loading} firstLoad={firstLoad} dataMissing={dataMissing} onReload={onReload} body={body} testId={testId} />;
  }
  return <AuthorizationInlineFrame labels={labels} firstLoad={firstLoad} failed={data.error || dataMissing} onReload={onReload} body={body} testId={testId} />;
}

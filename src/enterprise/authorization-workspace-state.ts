"use client";

/**
 * 业务权限工作区的数据加载与操作状态。从 authorization-workspace.tsx 拆出,
 * 类型只以 `import type` 取回,没有运行时循环引用。
 */
import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { toast } from "../toast";
import type {
  AuthorizationWorkspaceLabels,
  EnterpriseAuthorizationAdapter,
  EnterpriseAuthorizationWorkspaceProps,
  EnterpriseAuthzStatus,
  EnterpriseConnectionResult,
  EnterpriseCurrentGrant,
  EnterpriseDescriptorKey,
  EnterpriseIdentityIntegrationSettings,
  EnterpriseIdentityIntegrationSummary,
  EnterpriseManifestOverview,
  EnterprisePermissionCatalogItem,
  EnterprisePermissionSnapshot,
} from "./authorization-workspace";

export type AuthorizationIdentity = EnterpriseIdentityIntegrationSettings | EnterpriseIdentityIntegrationSummary;
export type AuthorizationSection = NonNullable<EnterpriseAuthorizationWorkspaceProps["section"]>;

interface AuthorizationLoadOptions {
  adapter: EnterpriseAuthorizationAdapter;
  canManage: boolean;
  section: AuthorizationSection;
  toastMode: boolean;
  loadFailed: string;
}

/** 管理视图一次并发拉齐的六份数据;宿主没实现的可选接口落成空值。 */
function loadAuthorizationLists(adapter: EnterpriseAuthorizationAdapter, canManage: boolean) {
  return Promise.all([
    adapter.loadStatus(),
    adapter.loadCatalog(),
    adapter.loadSnapshots(),
    canManage && adapter.loadManifest ? adapter.loadManifest() : null,
    adapter.loadMyGrants?.() ?? [],
    canManage && adapter.loadDescriptorKeys ? adapter.loadDescriptorKeys() : [],
  ]);
}

export function useAuthorizationData({ adapter, canManage, section, toastMode, loadFailed }: AuthorizationLoadOptions) {
  // Response redaction is host-independent: every non-manager gets business status only.
  const restrictedViewer = !canManage;
  const [identity, setIdentity] = useState<AuthorizationIdentity | null>(null);
  const [status, setStatus] = useState<EnterpriseAuthzStatus | null>(null);
  const [catalog, setCatalog] = useState<readonly EnterprisePermissionCatalogItem[]>([]);
  const [snapshots, setSnapshots] = useState<readonly EnterprisePermissionSnapshot[]>([]);
  const [manifest, setManifest] = useState<EnterpriseManifestOverview | null>(null);
  const [grants, setGrants] = useState<readonly EnterpriseCurrentGrant[]>([]);
  const [descriptorKeys, setDescriptorKeys] = useState<readonly EnterpriseDescriptorKey[]>([]);
  const [loading, setLoading] = useState(true); const [error, setError] = useState(false);
  const reload = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      if (section !== "authorization") setIdentity(await adapter.loadIdentity());
      if (section === "identity") return;
      if (restrictedViewer) { setStatus(await adapter.loadStatus()); return; }
      const [nextStatus, nextCatalog, nextSnapshots, nextManifest, nextGrants, nextKeys] = await loadAuthorizationLists(adapter, canManage);
      setStatus(nextStatus);
      setCatalog(nextCatalog);
      setSnapshots(nextSnapshots);
      setManifest(nextManifest);
      setGrants(nextGrants);
      setDescriptorKeys(nextKeys);
    } catch {
      setError(true);
      if (toastMode) toast.error(loadFailed);
    } finally {
      setLoading(false);
    }
  }, [adapter, canManage, loadFailed, restrictedViewer, section, toastMode]);
  useEffect(() => { const timer = window.setTimeout(() => void reload(), 0); return () => window.clearTimeout(timer); }, [reload]);
  return { restrictedViewer, identity, status, catalog, snapshots, setSnapshots, manifest, grants, descriptorKeys, setDescriptorKeys, loading, error, reload };
}

export type AuthorizationData = ReturnType<typeof useAuthorizationData>;

interface AuthorizationOperationOptions {
  adapter: EnterpriseAuthorizationAdapter;
  labels: AuthorizationWorkspaceLabels;
  toastMode: boolean;
  setSnapshots: Dispatch<SetStateAction<readonly EnterprisePermissionSnapshot[]>>;
}

export function useAuthorizationOperations({ adapter, labels, toastMode, setSnapshots }: AuthorizationOperationOptions) {
  const [connection, setConnection] = useState<EnterpriseConnectionResult | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null); const [testing, setTesting] = useState(false); const [refreshing, setRefreshing] = useState<string | null>(null);
  async function test() {
    setTesting(true); setOperationError(null);
    if (toastMode) setConnection(null);
    try {
      const next = await adapter.testConnection();
      if (toastMode) {
        if (next.ok) toast.success(`${labels.connectionOk} · ${next.latencyMs} ms`);
        else toast.error(labels.connectionFailed);
      } else setConnection(next);
    } catch {
      if (toastMode) toast.error(labels.connectionFailed);
      else setConnection({ ok: false, latencyMs: 0, error: { kind: "request", message: labels.connectionFailed } });
    } finally { setTesting(false); }
  }
  // 刷新结果的统一出口:inline 宿主写 operationError 面板,toast 宿主弹 toast。
  // 一键刷新传 silent=true,全成功时只清面板不播报(否则刷 N 个用户会弹 N 条 toast)。
  function reportRefresh(failure: string | null, silent = false) {
    if (!toastMode) setOperationError(failure);
    else if (failure) toast.error(failure);
    else if (!silent) toast.success(labels.refresh);
  }
  // 只做请求与状态更新,成败交给调用方播报:单行刷新一次一报,一键刷新汇总成一条。
  async function refresh(userId: string): Promise<boolean> {
    setRefreshing(userId);
    try {
      const next = await adapter.refreshSnapshot(userId);
      setSnapshots((current) => current.map((item) => item.userId === userId ? next : item));
      return true;
    } catch { return false; } finally { setRefreshing(null); }
  }
  return { connection, operationError, testing, refreshing, test, reportRefresh, refresh };
}

export type AuthorizationOperations = ReturnType<typeof useAuthorizationOperations>;

/** 只看「该显示的那一块有没有数据」;`error` 本身不等于缺数据。 */
export function authorizationDataMissing(section: AuthorizationSection, identity: AuthorizationIdentity | null, status: EnterpriseAuthzStatus | null): boolean {
  const identityMissing = section !== "authorization" && !identity;
  const authorizationMissing = section !== "identity" && !status;
  return identityMissing || authorizationMissing;
}

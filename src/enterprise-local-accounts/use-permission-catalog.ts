"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { EnterpriseLocalAccountsAdapter, LocalAccountsPermissionCatalogItem } from "./types";

type CatalogItems = readonly LocalAccountsPermissionCatalogItem[];

/**
 * 权限目录加载状态:进页面即预取,单飞共享在途请求,失败时 fail-closed。
 * 返回的 ensureCatalog 身份稳定(只随 adapter 变化)。
 */
export function usePermissionCatalog(adapter: EnterpriseLocalAccountsAdapter) {
  const [catalog, setCatalog] = useState<CatalogItems>([]);
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [catalogFailed, setCatalogFailed] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(false);

  // Keep ensureCatalog identity stable across catalog state updates so consumers
  // (create-modal open effect) do not re-fire when a slow catalog response lands.
  const catalogStateRef = useRef({ catalog, catalogLoaded, catalogFailed });
  catalogStateRef.current = { catalog, catalogLoaded, catalogFailed };

  // 单飞(single-flight):预取、创建按钮、对话框/抽屉可能并发调用,共享同一
  // 在途请求,避免后到的失败结果覆盖先前成功加载的目录。
  const catalogInFlightRef = useRef<Promise<CatalogItems> | null>(null);

  const ensureCatalog = useCallback(() => {
    const state = catalogStateRef.current;
    if (state.catalogLoaded && !state.catalogFailed) return Promise.resolve(state.catalog);
    if (catalogInFlightRef.current) return catalogInFlightRef.current;
    setCatalogLoading(true);
    const request = (async () => {
      try {
        const items = await adapter.loadPermissionCatalog();
        setCatalog(items);
        setCatalogLoaded(true);
        setCatalogFailed(false);
        catalogStateRef.current = { catalog: items, catalogLoaded: true, catalogFailed: false };
        return items;
      } catch {
        // Fail closed: empty catalog must not be treated as "loaded successfully".
        setCatalog([]);
        setCatalogLoaded(false);
        setCatalogFailed(true);
        catalogStateRef.current = { catalog: [], catalogLoaded: false, catalogFailed: true };
        return [] as CatalogItems;
      } finally {
        catalogInFlightRef.current = null;
        setCatalogLoading(false);
      }
    })();
    catalogInFlightRef.current = request;
    return request;
  }, [adapter]);

  // 目录很小且创建/编辑都要用:进页面就预取,点开编辑抽屉时无需再等目录往返。
  useEffect(() => {
    void ensureCatalog();
  }, [ensureCatalog]);

  return { catalog, catalogLoaded, catalogFailed, catalogLoading, ensureCatalog };
}

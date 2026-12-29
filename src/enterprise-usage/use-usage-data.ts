"use client";

import { useId } from "react";
import { useAsyncData, type AsyncData } from "../data/use-async-data";
import type { EnterpriseUsageAdapter, UsageOverview, UsagePageDetail, UsagePersonDetail, UsageRangeQuery } from "./types";

/**
 * 每个挂载的运营数据面一个缓存命名空间(`useId`):同页两个面、前后两个用例互不读到对方的缓存;
 * 不按适配器对象身份区分 —— 宿主每次渲染内联新建适配器对象也不会换键(不闪回骨架、不重发请求),
 * 请求总是用最新一次渲染的适配器发出。
 */
export function useUsageScope(): string {
  return `enterprise-usage:${useId()}`;
}

const rangeSearch = (q: UsageRangeQuery) => `?from=${q.from}&to=${q.to}`;

/**
 * 总览。键的资源部分不变、只换查询串,所以换统计周期时上一份数据留在画面上(`refreshing`)直到新数据到达。
 */
export function useUsageOverview(scope: string, adapter: EnterpriseUsageAdapter, q: UsageRangeQuery, enabled: boolean): AsyncData<UsageOverview> {
  return useAsyncData<UsageOverview>((signal) => adapter.overview(q, signal), enabled, {
    key: enabled ? `${scope}/overview${rangeSearch(q)}` : null,
  });
}

/** 某人的明细;没打开时停用。换一个人是新资源(不沿用上一个人的数据)。 */
export function useUsagePerson(scope: string, adapter: EnterpriseUsageAdapter, accountId: string | null, q: UsageRangeQuery): AsyncData<UsagePersonDetail> {
  const open = accountId !== null;
  return useAsyncData<UsagePersonDetail>((signal) => adapter.person(accountId ?? "", q, signal), open, {
    key: accountId !== null ? `${scope}/people/${encodeURIComponent(accountId)}${rangeSearch(q)}` : null,
  });
}

/** 某页面的明细(适配器有 `page` 时);路径放进键的资源部分,换页面不会先画上一个页面的数据。 */
export function useUsagePage(scope: string, adapter: EnterpriseUsageAdapter, path: string | null, q: UsageRangeQuery): AsyncData<UsagePageDetail> {
  const load = adapter.page;
  const open = path !== null && load !== undefined;
  return useAsyncData<UsagePageDetail>(
    (signal) => (load ? load.call(adapter, path ?? "", q, signal) : Promise.reject(new Error("adapter.page missing"))),
    open,
    { key: open && path !== null ? `${scope}/pages/${encodeURIComponent(path)}${rangeSearch(q)}` : null },
  );
}

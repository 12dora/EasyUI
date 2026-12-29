import type { Page } from "../table/table-query";
import type { EnterpriseLocalAccountsAdapter, LocalAccountListResult, LocalAccountSummary } from "./types";

export interface AccountsPageRequest {
  search: string;
  page: number;
  pageSize: number;
  signal: AbortSignal;
}

/**
 * 把适配器结果整理成一页。旧适配器忽略 `page` / `pageSize`、一次返回全部行:
 * 行数超过 `pageSize` 即视为这种实现,在前端切出当前页,总数取行数与 `meta.total` 的较大者。
 */
export function toAccountsPage(result: LocalAccountListResult, page: number, pageSize: number): Page<LocalAccountSummary> {
  if (result.data.length <= pageSize) {
    return { items: result.data, page, pageSize, total: result.meta.total };
  }
  const start = (page - 1) * pageSize;
  return {
    items: result.data.slice(start, start + pageSize),
    page,
    pageSize,
    total: Math.max(result.data.length, result.meta.total),
  };
}

/** 按页拉取账户列表;空搜索不下发 `search`。 */
export async function fetchAccountsPage(
  adapter: EnterpriseLocalAccountsAdapter,
  request: AccountsPageRequest,
): Promise<Page<LocalAccountSummary>> {
  const { search, page, pageSize, signal } = request;
  const result = await adapter.listAccounts(search ? { search, page, pageSize, signal } : { page, pageSize, signal });
  return toAccountsPage(result, page, pageSize);
}

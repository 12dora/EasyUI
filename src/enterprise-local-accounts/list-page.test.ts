import { describe, expect, it, vi } from "vitest";

import { fetchAccountsPage, toAccountsPage } from "./list-page";
import type { EnterpriseLocalAccountsAdapter, LocalAccountSummary } from "./types";

function row(index: number): LocalAccountSummary {
  return {
    id: `la-${index}`,
    username: `user${index}`,
    email: null,
    active: true,
    isAdmin: false,
    totpEnabled: false,
    passkeyCount: 0,
    mustChangePassword: false,
    permissionCount: 0,
    expiresAt: null,
    expired: false,
    createdAt: null,
  };
}

const rows = (count: number) => Array.from({ length: count }, (_, index) => row(index + 1));

describe("toAccountsPage", () => {
  it("服务端分页:原样采用当前页与 meta.total", () => {
    const page = toAccountsPage({ data: rows(20), meta: { total: 45 } }, 2, 20);
    expect(page).toMatchObject({ page: 2, pageSize: 20, total: 45 });
    expect(page.items).toHaveLength(20);
  });

  it("旧适配器返回全部行:前端切出第 3 页", () => {
    const page = toAccountsPage({ data: rows(45), meta: { total: 45 } }, 3, 20);
    expect(page.total).toBe(45);
    expect(page.items.map((item) => item.id)).toEqual(["la-41", "la-42", "la-43", "la-44", "la-45"]);
  });

  it("旧适配器 meta.total 偏小时以行数为准", () => {
    expect(toAccountsPage({ data: rows(30), meta: { total: 20 } }, 1, 20).total).toBe(30);
  });
});

describe("fetchAccountsPage", () => {
  it("下发 page / pageSize / signal,空搜索不带 search", async () => {
    const listAccounts = vi.fn().mockResolvedValue({ data: rows(1), meta: { total: 1 } });
    const adapter = { listAccounts } as unknown as EnterpriseLocalAccountsAdapter;
    const signal = new AbortController().signal;
    await fetchAccountsPage(adapter, { search: "", page: 1, pageSize: 20, signal });
    expect(listAccounts).toHaveBeenCalledWith({ page: 1, pageSize: 20, signal });
    await fetchAccountsPage(adapter, { search: "ops", page: 2, pageSize: 50, signal });
    expect(listAccounts).toHaveBeenLastCalledWith({ search: "ops", page: 2, pageSize: 50, signal });
  });
});

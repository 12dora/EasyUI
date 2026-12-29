"use client";

import { Typography } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useCallback, useMemo } from "react";
import { useAsyncData, type AsyncData } from "../data/use-async-data";
import type { UiLocale } from "../label-locale";
import { DataTable } from "../table/data-table";
import type { DataTableActions } from "../table/data-table-actions";
import type { Page, TableQuery, TableQueryConfig } from "../table/table-query";
import { useLocalTableQuery } from "../table/use-table-query";
import { AccountFacts, AccountStatusBadges } from "./account-status";
import { fetchAccountsPage } from "./list-page";
import type { EnterpriseLocalAccountsAdapter, EnterpriseLocalAccountsLabels, LocalAccountSummary } from "./types";

/** 列表只用分页状态;搜索框在表外,不进表头查询。 */
const LIST_QUERY: TableQueryConfig = { keys: [] };

export interface AccountsList {
  query: TableQuery;
  list: AsyncData<Page<LocalAccountSummary>>;
}

/**
 * 服务端分页的账户列表:页码 / 每页条数在本地查询状态里(不写 URL),
 * 请求带 `signal`,翻页或改搜索时旧请求被取消,不会出现后到的旧结果覆盖新页。
 */
export function useAccountsList(adapter: EnterpriseLocalAccountsAdapter, search: string): AccountsList {
  const query = useLocalTableQuery(LIST_QUERY);
  const { page, pageSize } = query.query;
  const load = useCallback(
    (signal: AbortSignal) => fetchAccountsPage(adapter, { search, page, pageSize, signal }),
    [adapter, search, page, pageSize],
  );
  const list = useAsyncData(load);
  return { query, list };
}

/** 用户名是纯文字;「权限」列写管理员;已开二次验证是属性,在名字下面用小字写,状态另有「状态」列。 */
function UsernameCell({ row, labels }: { row: LocalAccountSummary; labels: EnterpriseLocalAccountsLabels }) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <Typography.Text strong>{row.username}</Typography.Text>
      <AccountFacts account={row} labels={labels} omitAdmin />
    </span>
  );
}

function accountColumns(labels: EnterpriseLocalAccountsLabels, testId: string): ColumnsType<LocalAccountSummary> {
  return [
    {
      title: labels.username,
      dataIndex: "username",
      key: "username",
      render: (_: string, row) => <UsernameCell row={row} labels={labels} />,
    },
    {
      title: labels.email,
      dataIndex: "email",
      key: "email",
      render: (value: string | null) => value || labels.notAvailable,
    },
    {
      title: labels.status,
      key: "status",
      render: (_: unknown, row) => <AccountStatusBadges account={row} labels={labels} expiredTestId={`${testId}-expired-${row.id}`} />,
    },
    {
      title: labels.permissions,
      dataIndex: "permissionCount",
      key: "permissionCount",
      width: 120,
      render: (count: number, row) => (row.isAdmin ? labels.admin : labels.permissionCount(count)),
    },
  ];
}

export interface AccountsTableProps {
  labels: EnterpriseLocalAccountsLabels;
  locale: UiLocale;
  accounts: AccountsList;
  onOpen: (id: string) => void;
  /** 页面 testId:表格 `${testId}-table`,行内 `${testId}-expired-<id>` / `${testId}-open-<id>`。 */
  testId: string;
}

/** 账户表:DataTable(服务端分页、刷新时保留旧行调暗、手机卡片),空态文案沿用本页 labels。 */
export function AccountsTable({ labels, locale, accounts, onOpen, testId }: AccountsTableProps) {
  const columns = useMemo(() => accountColumns(labels, testId), [labels, testId]);
  const tableLabels = useMemo(() => ({ empty: labels.empty }), [labels.empty]);
  const actions = useMemo<DataTableActions<LocalAccountSummary>>(
    () => ({
      title: labels.actions,
      width: 100,
      // 行动作一律文字链接(强调由位置决定)
      items: (row) => [{ key: "open", label: labels.open, onSelect: () => onOpen(row.id), testId: `${testId}-open-${row.id}` }],
    }),
    [labels.actions, labels.open, onOpen, testId],
  );
  const { list, query } = accounts;
  return (
    <DataTable<LocalAccountSummary>
      testId={`${testId}-table`}
      rowKey="id"
      columns={columns}
      actions={actions}
      page={list.data}
      loading={list.loading || list.refreshing}
      query={query}
      labels={tableLabels}
      locale={locale}
    />
  );
}

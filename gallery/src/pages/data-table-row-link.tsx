import { Card, CardBody, CompactLayoutProvider, EasyRouterProvider, type EasyRouter } from "@easy-enterprise/ui";
import { DataTable, useLocalTableQuery, type TableQueryConfig } from "@easy-enterprise/ui/table";
import { useMemo, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { CONTRACT_QUERY, CONTRACTS, TABLE_LABELS, listContracts, useContractColumns, type Contract } from "./data-table-parts";

/*
 * 整行打开:`rowHref` 让行像链接一样 —— 点击 / 回车走注入的路由,⌘/Ctrl/中键在新标签页打开,
 * 点行内按钮不跳。陈列站用一个只记录地址的假路由,卡片形态用 CompactLayoutProvider 强制。
 */

const ROW_QUERY: TableQueryConfig = { ...CONTRACT_QUERY, defaults: { ...CONTRACT_QUERY.defaults, pageSize: 5 } };

const ACTIONS = {
  title: "操作",
  width: 88,
  items: () => [{ key: "approve", label: "审批" }],
};

const hrefOf = (row: Contract) => `#/contracts/${row.id}`;

function RowLinkTable({ testId }: { testId: string }) {
  const table = useLocalTableQuery(ROW_QUERY);
  const columns = useContractColumns(table);
  const page = listContracts({ ...table.listParams }, CONTRACTS.slice(0, 5));
  return (
    <DataTable<Contract>
      testId={testId}
      rowKey="id"
      columns={columns.slice(0, 4)}
      page={page}
      query={table}
      labels={TABLE_LABELS}
      actions={ACTIONS}
      rowHref={hrefOf}
    />
  );
}

export function RowLinkDemo() {
  const [visited, setVisited] = useState<string | null>(null);
  const router = useMemo<EasyRouter>(() => ({ navigate: (href) => setVisited(href) }), []);
  return (
    <Demo title="整行打开" description="rowHref:点击或回车打开详情,⌘/Ctrl/中键新标签页,行可聚焦;点行内按钮不跳。卡片形态同一手感。" testId="data-table-row-link">
      <EasyRouterProvider router={router}>
        <p className="m-0 text-caption text-ink-faint" data-test-id="data-table-row-link-visited">
          {visited ? `已打开 ${visited}` : "点任意一行"}
        </p>
        <StateGrid columns={2}>
          <Variant label="表格">
            <Card flush>
              <CardBody flush>
                <RowLinkTable testId="contracts-row-link" />
              </CardBody>
            </Card>
          </Variant>
          <Variant label="卡片(紧凑版式)">
            <div className="max-w-sm">
              <CompactLayoutProvider compact>
                <RowLinkTable testId="contracts-row-link-cards" />
              </CompactLayoutProvider>
            </div>
          </Variant>
        </StateGrid>
      </EasyRouterProvider>
    </Demo>
  );
}

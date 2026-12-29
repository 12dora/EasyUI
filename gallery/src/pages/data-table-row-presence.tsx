import { Button, Card, CardBody, CompactLayoutProvider } from "@easy-enterprise/ui";
import { DataTable, useLocalTableQuery, type RowMotionProp, type TableQueryConfig } from "@easy-enterprise/ui/table";
import { useMemo, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { CONTRACT_QUERY, CONTRACTS, TABLE_LABELS, listContracts, useContractColumns, type Contract } from "./data-table-parts";

/*
 * 行动画:`rowMotion` 开启后,移出的行先在原位淡出,播完才移除,其余行再平移补位;之后新加的行淡入
 * (「恢复全部」演示,首屏不播);`flash` 给状态签名,「通过」后状态变了的那一行闪一次底色。
 * 翻页 / 换筛选整页替换数据时不播。缺省关闭;卡片形态同一口径。
 */

const PRESENCE_QUERY: TableQueryConfig = { ...CONTRACT_QUERY, defaults: { ...CONTRACT_QUERY.defaults, pageSize: 6 } };
const SOURCE = CONTRACTS.slice(0, 6);
const SHOWN = new Set(["code", "customer", "status"]);
const ROW_MOTION: RowMotionProp<Contract> = { flash: (row) => row.status };

function PresenceTable({ testId }: { testId: string }) {
  const table = useLocalTableQuery(PRESENCE_QUERY);
  const all = useContractColumns(table);
  const columns = useMemo(() => all.filter((column) => SHOWN.has(String((column as { dataIndex?: unknown }).dataIndex))), [all]);
  const [rows, setRows] = useState<readonly Contract[]>(SOURCE);
  const page = listContracts({ ...table.listParams }, rows);
  const approve = (id: string) => setRows((current) => current.map((item) => (item.id === id ? { ...item, status: "signed" as const } : item)));
  const actions = {
    title: "操作",
    width: 120,
    items: (row: Contract) => [
      { key: "approve", label: "通过", testId: `${testId}-approve-${row.id}`, disabled: row.status === "signed", onSelect: () => approve(row.id) },
      { key: "remove", label: "移出", danger: true, testId: `${testId}-remove-${row.id}`, onSelect: () => setRows((current) => current.filter((item) => item.id !== row.id)) },
    ],
  };
  return (
    <div className="flex flex-col gap-2">
      <DataTable<Contract>
        testId={testId}
        rowKey="id"
        columns={columns}
        page={page}
        query={table}
        labels={TABLE_LABELS}
        actions={actions}
        rowMotion={ROW_MOTION}
      />
      <div>
        <Button variant="outline" size="sm" testId={`${testId}-reset`} onClick={() => setRows(SOURCE)}>
          恢复全部
        </Button>
      </div>
    </div>
  );
}

export function RowMotionDemo() {
  return (
    <Demo
      title="行动画"
      description="rowMotion:移出的行原位淡出后再移除,其余行平移补位;新加的行淡入(首屏、翻页不播);flash 让状态变了的行闪一次。缺省关闭。"
      testId="data-table-row-presence"
    >
      <StateGrid columns={2}>
        <Variant label="表格">
          <Card flush>
            <CardBody flush>
              <PresenceTable testId="contracts-presence" />
            </CardBody>
          </Card>
        </Variant>
        <Variant label="卡片(紧凑版式)">
          <div className="max-w-sm">
            <CompactLayoutProvider compact>
              <PresenceTable testId="contracts-presence-cards" />
            </CompactLayoutProvider>
          </div>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

import { CompactLayoutProvider } from "@easy-enterprise/ui";
import { ClientTable, type MobileColumn } from "@easy-enterprise/ui/table";

import { Demo, StateGrid, Variant } from "../demo";
import { TABLE_LABELS } from "./data-table-parts";

/*
 * 列选项 `merge`:相邻行同值合成一格。按屏幕顺序算(排序、翻页后重算,不跨页);
 * 「合同」写 `mergeWithin: "customer"`,只在同一客户内合并。手机卡片仍一行一张卡。
 */

interface Line {
  id: string;
  customer: string;
  contract: string;
  product: string;
  quantity: number;
}

const LINES: Line[] = [
  { id: "1", customer: "华东精工", contract: "HT-2026-031", product: "伺服电机", quantity: 12 },
  { id: "2", customer: "华东精工", contract: "HT-2026-031", product: "控制柜", quantity: 2 },
  { id: "3", customer: "华东精工", contract: "HT-2026-044", product: "传感器套件", quantity: 40 },
  { id: "4", customer: "远航贸易", contract: "HT-2026-044", product: "伺服电机", quantity: 6 },
  { id: "5", customer: "远航贸易", contract: "HT-2026-052", product: "安装调试", quantity: 1 },
  { id: "6", customer: "星海科技", contract: "HT-2026-058", product: "控制柜", quantity: 3 },
  { id: "7", customer: "星海科技", contract: "HT-2026-058", product: "年度维保", quantity: 1 },
];

const byText = (pick: (row: Line) => string) => (a: Line, b: Line) => pick(a).localeCompare(pick(b), "zh-CN");

const COLUMNS: MobileColumn<Line>[] = [
  { title: "客户", dataIndex: "customer", key: "customer", width: 140, mobile: "title", merge: true, sorter: byText((row) => row.customer) },
  { title: "合同", dataIndex: "contract", key: "contract", width: 140, merge: true, mergeWithin: "customer" },
  { title: "产品", dataIndex: "product", key: "product", width: 140, sorter: byText((row) => row.product) },
  { title: "数量", dataIndex: "quantity", key: "quantity", width: 96, align: "right", kind: "quantity", sorter: (a, b) => a.quantity - b.quantity },
];

export function MergeDemo() {
  return (
    <Demo
      title="合并单元格"
      description="客户、合同列写 merge,相邻同值合成一格;合同只在同一客户内合并。按产品排序或翻页后按屏幕顺序重算。"
      testId="client-table-merge"
    >
      <StateGrid columns={2}>
        <Variant label="按客户排序(每页 5 条)">
          <ClientTable<Line>
            testId="lines-merge"
            rowKey="id"
            columns={COLUMNS}
            rows={LINES}
            labels={TABLE_LABELS}
            defaultSort={{ key: "customer", order: "asc" }}
            pagination={{ pageSize: 5, showSizeChanger: false }}
          />
        </Variant>
        <Variant label="卡片">
          <CompactLayoutProvider compact>
            <ClientTable<Line> testId="lines-merge-cards" rowKey="id" columns={COLUMNS} rows={LINES} labels={TABLE_LABELS} pagination={false} />
          </CompactLayoutProvider>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

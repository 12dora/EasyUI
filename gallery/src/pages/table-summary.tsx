"use client";

import { ClientTable, TableSummary, TableSummaryCell, TableSummaryRow, type MobileColumn } from "@easy-enterprise/ui/table";

import { Demo } from "../demo";
import { TABLE_LABELS } from "./data-table-parts";

/* TableSummary / TableSummaryRow / TableSummaryCell:antd `Table.Summary` 原样再导出,用在 `summary` 渲染函数里自定义汇总行。 */

interface Line {
  id: string;
  item: string;
  quantity: number;
  amount: number;
}

const LINES: Line[] = [
  { id: "l1", item: "伺服电机", quantity: 3, amount: 3840 },
  { id: "l2", item: "控制柜", quantity: 1, amount: 9600 },
  { id: "l3", item: "安装调试", quantity: 2, amount: 200 },
];

const COLUMNS: MobileColumn<Line>[] = [
  { title: "品名", dataIndex: "item", key: "item", mobile: "title" },
  { title: "数量", dataIndex: "quantity", key: "quantity", align: "right" },
  { title: "金额", dataIndex: "amount", key: "amount", align: "right" },
];

export default function TableSummaryPage() {
  const quantity = LINES.reduce((sum, line) => sum + line.quantity, 0);
  const amount = LINES.reduce((sum, line) => sum + line.amount, 0);
  return (
    <div data-gallery-page="table-summary" className="flex flex-col gap-8">
      <Demo title="自定义汇总行" description="summary 渲染函数里用 TableSummary / TableSummaryRow / TableSummaryCell 排版;只在桌面表格显示。">
        <ClientTable<Line>
          testId="demo-table-summary"
          rowKey="id"
          columns={COLUMNS}
          rows={LINES}
          labels={TABLE_LABELS}
          pagination={false}
          summary={() => (
            <TableSummary>
              <TableSummaryRow>
                <TableSummaryCell index={0}>合计</TableSummaryCell>
                <TableSummaryCell index={1} align="right">{quantity}</TableSummaryCell>
                <TableSummaryCell index={2} align="right">{amount}</TableSummaryCell>
              </TableSummaryRow>
            </TableSummary>
          )}
        />
      </Demo>
    </div>
  );
}

import { CompactLayoutProvider } from "@easy-enterprise/ui";
import { ClientTable, moneyColumn, quantityColumn, type MobileColumn } from "@easy-enterprise/ui/table";

import { Demo, StateGrid, Variant } from "../demo";
import { TABLE_LABELS } from "./data-table-parts";

/*
 * ClientTable 的合计:列上写 `aggregate: "sum"` 才对已加载的行精确求和(单价列用同一个金额预设,不能默认求和);
 * 金额列的 `currency` 给了函数就按币种分开显示,从不跨币种相加。手机卡片在列表后面出一张「合计」卡。
 */

interface Line {
  id: string;
  item: string;
  currency: "CNY" | "USD";
  /** 十进制字符串:合计走精确十进制,不会出现 0.1 + 0.2。 */
  price: string;
  quantity: number;
  amount: string;
}

const LINES: Line[] = [
  { id: "l1", item: "伺服电机", currency: "CNY", price: "1280.10", quantity: 3, amount: "3840.30" },
  { id: "l2", item: "控制柜", currency: "CNY", price: "9600.20", quantity: 1, amount: "9600.20" },
  { id: "l3", item: "传感器套件", currency: "USD", price: "45.10", quantity: 20, amount: "902.00" },
  { id: "l4", item: "安装调试", currency: "CNY", price: "0.10", quantity: 2, amount: "0.20" },
  { id: "l5", item: "年度维保", currency: "USD", price: "300.00", quantity: 1, amount: "300.00" },
];

const COLUMNS: MobileColumn<Line>[] = [
  { title: "品名", dataIndex: "item", key: "item", mobile: "title", width: 140 },
  moneyColumn<Line>({ title: "单价", key: "price" }, { pick: (row) => row.price, currency: (row) => row.currency }),
  quantityColumn<Line>({ title: "数量", key: "quantity", aggregate: "sum" }, { pick: (row) => row.quantity, decimals: 0 }),
  moneyColumn<Line>({ title: "金额", key: "amount", aggregate: "sum" }, { pick: (row) => row.amount, currency: (row) => row.currency }),
];

export function AggregateDemo() {
  return (
    <Demo
      title="合计"
      description="数量、金额列写 aggregate: 'sum',合计行按币种分开显示;单价列不求和。紧凑版式下合计变成列表后面的一张卡。"
      testId="client-table-aggregate"
    >
      <StateGrid columns={2}>
        <Variant label="表格">
          <ClientTable<Line> testId="lines-aggregate" rowKey="id" columns={COLUMNS} rows={LINES} labels={TABLE_LABELS} pagination={false} />
        </Variant>
        <Variant label="卡片">
          <CompactLayoutProvider compact>
            <ClientTable<Line> testId="lines-aggregate-cards" rowKey="id" columns={COLUMNS} rows={LINES} labels={TABLE_LABELS} pagination={false} />
          </CompactLayoutProvider>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

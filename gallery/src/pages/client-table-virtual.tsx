import { ClientTable, type MobileColumn } from "@easy-enterprise/ui/table";

import { Demo, StateGrid, Variant } from "../demo";
import { TABLE_LABELS } from "./data-table-parts";

/*
 * ClientTable 的虚拟滚动(`virtual`):一万行一次显示,只渲染视口里的行。
 * `{ height }` 固定表体高度;`true` 填满父容器(父容器要有确定高度)。`scroll.x` 自动取列宽之和。
 */

interface Order {
  id: string;
  no: string;
  customer: string;
  region: string;
  amount: number;
}

const REGIONS = ["华东", "华南", "华北", "西南", "西北"];

const ORDERS: Order[] = Array.from({ length: 10_000 }, (_, index) => ({
  id: `o${index}`,
  no: `SO-${String(100000 + index)}`,
  customer: `示例客户 ${(index % 997) + 1}`,
  region: REGIONS[index % REGIONS.length]!,
  amount: ((index * 7919) % 100000) / 10,
}));

const COLUMNS: MobileColumn<Order>[] = [
  { title: "单号", dataIndex: "no", key: "no", width: 140, fixed: "left" },
  { title: "客户", dataIndex: "customer", key: "customer", width: 200 },
  { title: "区域", dataIndex: "region", key: "region", width: 100 },
  { title: "金额", dataIndex: "amount", key: "amount", width: 140, align: "right", render: (value: number) => value.toFixed(2) },
];

export function VirtualDemo() {
  return (
    <Demo title="虚拟滚动" description="一万行不分页:只渲染视口里的行。固定表体高度用 virtual={{ height }};填满父容器用 virtual(父容器要有确定高度)。" testId="client-table-virtual">
      <StateGrid columns={2}>
        <Variant label="virtual={{ height: 360 }}">
          <ClientTable<Order> testId="orders-virtual" rowKey="id" columns={COLUMNS} rows={ORDERS} labels={TABLE_LABELS} pagination={false} virtual={{ height: 360 }} />
        </Variant>
        <Variant label="virtual(填满 h-96 的父容器)">
          <div className="h-96" data-test-id="orders-virtual-fill-box">
            <ClientTable<Order> testId="orders-virtual-fill" rowKey="id" columns={COLUMNS} rows={ORDERS} labels={TABLE_LABELS} pagination={false} virtual />
          </div>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

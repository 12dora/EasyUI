"use client";

import { Card, CardBody, CardHeader, InlineNotice } from "@easy-enterprise/ui";
import {
  ClientTable,
  actionsColumn,
  dateColumn,
  moneyColumn,
  numericColumn,
  personColumn,
  quantityColumn,
  statusColumn,
  TableDefaultsProvider,
  withEllipsis,
  type MobileColumn,
  type PersonValue,
  type RowAction,
} from "@easy-enterprise/ui/table";
import { useMemo } from "react";

import { Demo } from "../demo";
import { TABLE_LABELS } from "./data-table-parts";

/*
 * 列预设陈列页:dateColumn / moneyColumn / quantityColumn / numericColumn / statusColumn / personColumn / actionsColumn。
 * 预设拥有 render,宿主只给取值函数;桌面空值一律显示「—」,手机卡片按 empty 策略丢掉空字段。
 */

interface Order {
  id: string;
  code: string;
  customer: string;
  orderedAt: string | null;
  amount: number | null;
  currency: "CNY" | "USD";
  quantity: number | null;
  unit: string;
  status: string | null;
  owner: PersonValue | null;
}

const STATUS_LABELS: Readonly<Record<string, string>> = {
  draft: "草稿",
  pending: "待审批",
  in_progress: "进行中",
  approved: "已通过",
  rejected: "已驳回",
  archived: "已归档",
};

type OrderRow = readonly [
  customer: string,
  orderedAt: string | null,
  amount: number | null,
  currency: "CNY" | "USD",
  quantity: number | null,
  unit: string,
  status: string | null,
  owner: string | null,
];

const ROWS: readonly OrderRow[] = [
  ["星河物流", "2026-10-16", 1286400, "CNY", 120, "件", "approved", "王小明"],
  ["远航贸易", "2026-10-15", 49600.5, "USD", 36, "箱", "in_progress", "张三"],
  ["宏达机电", "2026-10-14", 0, "CNY", 0, "台", "draft", "李娜"],
  ["青松医疗", null, 86000, "CNY", 12.5, "吨", "pending", null],
  ["蓝湾食品", "2026-10-12", null, "CNY", null, "件", "rejected", "赵磊"],
  ["华东精工", "2026-10-11", 352000, "CNY", 8, "套", "approved", "陈静"],
  ["北辰仪器", "2026-10-10", 12800, "USD", 4, "台", null, "刘洋"],
  ["南山建材", "2026-10-09", 735000, "CNY", 2400, "吨", "archived", "周敏"],
  ["云帆科技", "2026-10-08", 0, "USD", 1, "套", "pending", "孙浩"],
  ["金穗粮油", null, null, "CNY", null, "吨", null, null],
  ["清源环保", "2026-10-06", 215300.75, "CNY", 60, "件", "in_progress", "欧阳文轩"],
  ["瑞丰纺织", "2026-10-05", 18900, "CNY", 300, "米", "approved", "吴倩"],
];

const ORDERS: readonly Order[] = ROWS.map(([customer, orderedAt, amount, currency, quantity, unit, status, owner], index) => ({
  id: `o-${index + 1}`,
  code: `SO-2026-${String(1201 + index)}`,
  customer,
  orderedAt,
  amount,
  currency,
  quantity,
  unit,
  status,
  owner: owner ? { name: owner } : null,
}));

function useOrderColumns(): MobileColumn<Order>[] {
  return useMemo(
    () => [
      { title: "订单编号", dataIndex: "code", key: "code", mobile: "title", width: 140 },
      { title: "客户", dataIndex: "customer", key: "customer", width: 120 },
      dateColumn<Order>({ title: "下单日期", key: "orderedAt" }, { pick: (row) => row.orderedAt }),
      moneyColumn<Order>({ title: "金额", key: "amount" }, { pick: (row) => row.amount, currency: (row) => row.currency }),
      quantityColumn<Order>({ title: "数量", key: "quantity" }, { pick: (row) => row.quantity, unit: (row) => row.unit, decimals: 1 }),
      statusColumn<Order>({ title: "状态", key: "status" }, { pick: (row) => row.status, labels: STATUS_LABELS }),
      personColumn<Order>({ title: "负责人", key: "owner" }, { pick: (row) => row.owner, avatar: true }),
      actionsColumn<Order>({ title: "操作" }, { items: () => [{ key: "view", label: "查看" }], width: "one" }),
    ],
    [],
  );
}

const NOTES: readonly string[] = [
  "年度框架协议,分三批交付,首批已于十月中旬到港,剩余两批视客户产线排期再定。",
  "美元结算,汇率按下单日中间价锁定。",
  "",
  "冷链运输,签收时需随附温度记录单。",
];

/** 毛利率(比值)与单价,按行序取;null = 缺数据。 */
const MARGINS: readonly (number | null)[] = [0.182, -0.035, 0, 0.264, null, 0.121];
const UNIT_PRICES: readonly (number | null)[] = [12.5, 0.0825, 0, 368, null, 4.2];

function useNumericColumns(): MobileColumn<Order>[] {
  return useMemo(
    () => [
      { title: "客户", dataIndex: "customer", key: "customer", mobile: "title", width: 120 },
      numericColumn<Order>({ title: "件数", key: "count" }, { pick: (row) => row.quantity, format: "integer", unit: (row) => row.unit }),
      numericColumn<Order>({ title: "毛利率", key: "margin" }, { pick: (row) => MARGINS[ORDERS.indexOf(row)], format: "percent", signed: true }),
      moneyColumn<Order>(
        { title: "单价", key: "unitPrice" },
        {
          pick: (row) => UNIT_PRICES[ORDERS.indexOf(row)],
          currency: (row) => row.currency,
          decimals: (_row, currency, value) => (currency === "USD" && Math.abs(value) < 1 ? 4 : 2),
          unit: (row) => `/${row.unit}`,
        },
      ),
    ],
    [],
  );
}

function NumericDemo() {
  const columns = useNumericColumns();
  return (
    <Demo
      title="数值列"
      description="numericColumn:整数 / 小数 / 百分比(输入比值),右对齐、等宽数字,0 照常显示;金额仍用 moneyColumn,可带计价单位与按币种的小数位。"
    >
      <ClientTable<Order> testId="column-presets-numeric" rowKey="id" columns={columns} rows={ORDERS.slice(0, 6)} labels={TABLE_LABELS} pagination={false} />
    </Demo>
  );
}

function useDefaultsColumns(): MobileColumn<Order>[] {
  return useMemo(
    () => [
      { title: "客户", dataIndex: "customer", key: "customer", mobile: "title", width: 120 },
      withEllipsis<Order>({ title: "备注", key: "note", render: (_value, _row, index) => NOTES[index] }, 240),
      dateColumn<Order>({ title: "下单日期", key: "orderedAt" }, { pick: (row) => row.orderedAt }),
      personColumn<Order>({ title: "负责人", key: "owner" }, { pick: (row) => row.owner }),
    ],
    [],
  );
}

function TableDefaultsDemo() {
  const columns = useDefaultsColumns();
  return (
    <Demo
      title="表格缺省"
      description="TableDefaultsProvider(或 EasyUIProvider tableDefaults)统一截断行数、空值占位与卡片空字段;单列 lines / fallback 与表格 hideEmptyFields 仍优先。此处:截两行、占位「-」。"
    >
      <TableDefaultsProvider ellipsisLines={2} emptyPlaceholder="-">
        <ClientTable<Order> testId="table-defaults" rowKey="id" columns={columns} rows={ORDERS.slice(0, 4)} labels={TABLE_LABELS} pagination={false} />
      </TableDefaultsProvider>
    </Demo>
  );
}

interface WarehouseTask {
  id: string;
  code: string;
  customer: string;
  tons: number;
  kind: "single" | "double" | "long";
}

const WAREHOUSE_TASKS: readonly WarehouseTask[] = [
  { id: "w1", code: "DN-2026-101", customer: "星河物流", tons: 18.5, kind: "single" },
  { id: "w2", code: "DN-2026-102", customer: "远航贸易", tons: 12.0, kind: "double" },
  { id: "w3", code: "RO-2026-019", customer: "华东精工", tons: 6.4, kind: "long" },
];

const noop = () => undefined;

/** 结构化行动作:库画 xs 文字链接(主动作排第一),超过 2 个进「⋯」;`danger` 是同档的 ghost-danger。 */
function warehouseActions(row: WarehouseTask): readonly RowAction[] {
  if (row.kind === "single") return [{ key: "out", label: "确认出库", onSelect: noop }];
  if (row.kind === "double") return [{ key: "link", label: "关联出库单", onSelect: noop }, { key: "lot", label: "补选批号", onSelect: noop }];
  return [
    { key: "red", label: "生成红字出库单", onSelect: noop },
    { key: "view", label: "查看", onSelect: noop },
    { key: "void", label: "作废", danger: true, onSelect: noop },
  ];
}

function useMeasuredActionsColumns(): MobileColumn<WarehouseTask>[] {
  return useMemo(
    () => [
      { title: "单号", dataIndex: "code", key: "code", mobile: "title", width: 132 },
      { title: "客户", dataIndex: "customer", key: "customer" },
      quantityColumn<WarehouseTask>({ title: "数量", key: "tons" }, { pick: (row) => row.tons, unit: "吨", decimals: 1 }),
      actionsColumn<WarehouseTask>({ title: "操作" }, { width: 80, items: warehouseActions }),
    ],
    [],
  );
}

function MeasuredActionsDemo() {
  const columns = useMeasuredActionsColumns();
  return (
    <Demo
      title="实测操作列(actionsColumn)"
      description="actionsColumn(col, { items }):库画 xs 文字链接,表头与按钮居中,超过 2 个进「⋯」;动作条永不折行,width 仅作下限(本例传 80),按本页最宽操作格自动扩宽,仍钉在右侧。"
    >
      <Card flush>
        <ClientTable<WarehouseTask>
          testId="column-presets-measured-actions"
          rowKey="id"
          columns={columns}
          rows={WAREHOUSE_TASKS}
          labels={TABLE_LABELS}
          pagination={false}
        />
      </Card>
    </Demo>
  );
}

export default function ColumnPresetsPage() {
  const columns = useOrderColumns();
  return (
    <div data-gallery-page="column-presets" className="flex flex-col gap-8">
      <Demo
        title="列预设"
        description="日期、金额(按行币种)、数量(带单位)、状态、负责人与操作列;宽度、对齐、不换行由预设统一。"
      >
        <Card>
          <CardHeader title="销售订单" count={ORDERS.length} />
          <CardBody>
            <ClientTable<Order> testId="column-presets" rowKey="id" columns={columns} rows={ORDERS} labels={TABLE_LABELS} pagination={false} />
          </CardBody>
        </Card>
      </Demo>
      <MeasuredActionsDemo />
      <Demo title="空值与零值">
        <InlineNotice
          tone="info"
          message="桌面表格的空值统一显示「—」;金额 0 显示 0.00,null 才是「—」。数量 0 照常显示。切换到「手机 390」后,卡片隐藏空字段。"
        />
      </Demo>
      <NumericDemo />
      <TableDefaultsDemo />
    </div>
  );
}

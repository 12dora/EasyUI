import { Card, CardBody, CardHeader } from "@easy-enterprise/ui";
import { DensityTable, type MobileColumn } from "@easy-enterprise/ui/table";
import { InlineEditCell, InlineEditScope } from "@easy-enterprise/ui/table/inline-edit-cell";
import { useMemo, useState } from "react";

import { Demo } from "../demo";

/*
 * InlineEditCell 陈列页:只读表格里一格的就地编辑。点「修改」(空值时「补填」)原位换成输入框 +「保存」「取消」,
 * 行高不变;Enter 保存、Esc 只取消这一格。演示保存 600ms 后成功;用途里含「失败」时模拟服务端拒收,错误挂在输入框上。
 */

interface Reservation {
  id: string;
  number: string;
  purpose: string | null;
  by: string;
  mine: boolean;
}

const ROWS: Reservation[] = [
  { id: "r1", number: "SO202612001", purpose: "某客户补录 ERP 订单", by: "王小明", mine: true },
  { id: "r2", number: "SO202612002", purpose: null, by: "王小明", mine: true },
  { id: "r3", number: "SO202612003", purpose: "样品单", by: "张三", mine: false },
];

const SAVE_DELAY_MS = 600;

function fakeSave(text: string): Promise<void> {
  return new Promise((resolve, reject) =>
    window.setTimeout(() => (text.includes("失败") ? reject(new Error("只有生成人可以修改用途")) : resolve()), SAVE_DELAY_MS),
  );
}

function ReservationTable({ testId }: { testId: string }) {
  const [rows, setRows] = useState(ROWS);
  const columns = useMemo<MobileColumn<Reservation>[]>(
    () => [
      { title: "订单号", dataIndex: "number", key: "number", width: 140 },
      {
        title: "用途",
        key: "purpose",
        width: 320,
        render: (_: unknown, row: Reservation) => (
          <InlineEditCell
            value={row.purpose}
            label="用途"
            editable={row.mine}
            editKey={row.id}
            maxLength={200}
            placeholder="如：某客户补录 ERP 订单"
            labels={row.purpose ? undefined : { edit: "补填" }}
            validate={(text) => (text.trim() ? null : "请填写用途")}
            errorText={(cause) => (cause instanceof Error ? cause.message : "保存失败，请重试")}
            onSave={async (text) => {
              const next = text.trim();
              await fakeSave(next);
              setRows((current) => current.map((item) => (item.id === row.id ? { ...item, purpose: next } : item)));
            }}
            testId={`${testId}-purpose-${row.id}`}
          />
        ),
      },
      { title: "生成人", dataIndex: "by", key: "by", width: 100 },
    ],
    [testId],
  );
  return (
    <InlineEditScope>
      <DensityTable<Reservation> testId={testId} rowKey="id" columns={columns} dataSource={rows} pagination={false} />
    </InlineEditScope>
  );
}

export default function InlineEditCellPage() {
  return (
    <div data-gallery-page="inline-edit-cell" className="flex flex-col gap-8">
      <Demo
        title="格子就地编辑"
        description="InlineEditCell:读态是值 + 行尾「修改」;编辑态在同一位置换成 24px 输入框,「修改」原位换成「保存」「取消」,行高不跳。Enter 保存,Esc 只取消这一格,失焦不保存;保存失败留在编辑态,错误挂在输入框上(悬停 / 聚焦看原文)。放进 InlineEditScope 时一张表同一时间只有一格在编辑。别人生成的行(第 3 行)只读。"
        testId="inline-edit-cell"
      >
        <Card flush>
          <CardHeader title="最近生成" count={ROWS.length} />
          <CardBody flush>
            <ReservationTable testId="inline-edit-cell-table" />
          </CardBody>
        </Card>
      </Demo>
    </div>
  );
}

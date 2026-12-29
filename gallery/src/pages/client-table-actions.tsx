import { Button } from "@easy-enterprise/ui";
import { ClientTable, type DataTableActions, type MobileColumn } from "@easy-enterprise/ui/table";
import { useState } from "react";

import { Demo, Variant } from "../demo";
import { TABLE_LABELS } from "./data-table-parts";

/*
 * 操作列按列对齐:各行动作个数不同,从右数同一位置的动作落在同一列,只有一个动作的行落在最右一列。
 * `maxInline: 3` 让三个动作都直接露出;第 4 个起进「⋯」。「生成」进行中时转圈盖在自己的文字上,各列不动。
 */

interface DocRow {
  id: string;
  name: string;
  actions: string[];
}

const DOCS: DocRow[] = [
  { id: "d1", name: "质检报告", actions: ["上传", "生成", "豁免"] },
  { id: "d2", name: "装箱单", actions: ["上传", "豁免"] },
  { id: "d3", name: "提单", actions: ["重新上传"] },
  { id: "d4", name: "产地证", actions: ["取消豁免"] },
  { id: "d5", name: "商业发票", actions: ["上传", "生成", "豁免", "查看", "作废"] },
  { id: "d6", name: "保险单", actions: [] },
];

const COLUMNS: MobileColumn<DocRow>[] = [{ title: "单证", dataIndex: "name", key: "name", mobile: "title" }];

/** 前面的行只有一个短动作,后面的行更宽、更多:滚到时各列加宽。 */
const LONG: DocRow[] = Array.from({ length: 400 }, (_, index) => ({ id: `v${index}`, name: `单证 ${index + 1}`, actions: index < 200 ? ["上传"] : ["生成单据", "重新上传"] }));

export function ClientTableActionsDemo() {
  const [busy, setBusy] = useState(false);
  const actions: DataTableActions<DocRow> = {
    title: "操作",
    maxInline: 3,
    testId: "doc-actions",
    items: (row) => row.actions.map((label) => ({ key: label, label, danger: label === "作废", loading: busy && label === "生成", testId: `${row.id}-${label}` })),
    note: () => "由货代提供",
  };
  return (
    <Demo title="操作列按列对齐" description="各行动作从右往左落在同一组列里,只有一个动作的行落在最右一列;列宽取本页该列最宽的动作,表头对着整块居中。" testId="client-table-actions">
      <div className="flex flex-col gap-4">
        <Variant label="动作个数不同(maxInline: 3)">
          <div className="flex flex-col items-start gap-2">
            <Button size="sm" onClick={() => setBusy((value) => !value)} testId="doc-actions-busy">切换「生成」进行中</Button>
            <div className="w-[720px] max-w-full">
              <ClientTable<DocRow> testId="docs-actions" rowKey="id" columns={COLUMNS} rows={DOCS} labels={TABLE_LABELS} pagination={false} mobile="table" actions={actions} />
            </div>
          </div>
        </Variant>
        <Variant label="虚拟滚动:滚进来的行更宽">
          <div className="w-[720px] max-w-full">
            <ClientTable<DocRow>
              testId="docs-actions-virtual"
              rowKey="id"
              columns={[{ title: "单证", dataIndex: "name", key: "name", width: 320 }]}
              rows={LONG}
              labels={TABLE_LABELS}
              pagination={false}
              mobile="table"
              virtual={{ height: 240 }}
              actions={{ title: "操作", items: (row) => row.actions.map((label) => ({ key: label, label })) }}
            />
          </div>
        </Variant>
      </div>
    </Demo>
  );
}

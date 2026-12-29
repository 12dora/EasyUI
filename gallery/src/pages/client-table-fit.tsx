import { ClientTable, actionsColumn, dateColumn, moneyColumn, withEllipsis, type MobileColumn } from "@easy-enterprise/ui/table";

import { Demo, Variant } from "../demo";
import { TABLE_LABELS } from "./data-table-parts";

/*
 * 列表表格的按内容定宽 + 余量(列 `fit` / `grow`,与 EditableTable 同一套):6 列待审队列。
 * 「客户」`withEllipsis(col, { fit: { max: 220 } })`:宽 = 本页最长的名字,超过 220px 才省略(悬停看全文);
 * 「发票号」`fit: true`:20 位数电号码整串显示;日期 / 金额 / 尾差按预设定宽;「操作」`grow: 1` 拿走余量(按钮仍靠右)。
 * 窄容器:客户列先往下限收窄(省略),再不够才横向滚动;宽容器:余量全落在操作列,名称列不被拉宽。
 */

interface InvoiceRow {
  id: string;
  customer: string;
  code: string;
  date: string;
  amount: string;
  tail: string;
}

const ROWS: InvoiceRow[] = [
  { id: "i1", customer: "示例机电", code: "26332000000123456789", date: "2026-12-01", amount: "12800.00", tail: "0.00" },
  { id: "i2", customer: "张三建材", code: "26332000000123456790", date: "2026-12-02", amount: "3560.40", tail: "0.01" },
  { id: "i3", customer: "示例新材料科技股份有限公司华东分公司", code: "26332000000123456791", date: "2026-12-03", amount: "98000.00", tail: "-0.02" },
  { id: "i4", customer: "王小明贸易", code: "26332000000123456792", date: "2026-12-04", amount: "560.00", tail: "0.00" },
];

/** 只有短名字:客户列收到最长短名字的宽(远小于 220),余量全落在操作列。 */
const SHORT_ROWS: InvoiceRow[] = ROWS.filter((row) => row.id !== "i3");

const COLUMNS: MobileColumn<InvoiceRow>[] = [
  withEllipsis<InvoiceRow>({ title: "客户", dataIndex: "customer", key: "customer", mobile: "title" }, { fit: { max: 220 } }),
  { title: "发票号", dataIndex: "code", key: "code", fit: true },
  dateColumn<InvoiceRow>({ title: "开票日期", key: "date" }, { pick: (row) => row.date }),
  moneyColumn<InvoiceRow>({ title: "价税合计", key: "amount" }, { pick: (row) => row.amount }),
  { title: "尾差", dataIndex: "tail", key: "tail", width: 96, align: "right" },
  actionsColumn<InvoiceRow>({ title: "审核并制单" }, { items: () => [{ key: "audit", label: "审核并制单" }], width: "one", grow: 1 }),
];

export function ClientTableFitDemo() {
  return (
    <Demo
      title="按内容定宽 · 余量给操作列"
      description="客户列宽跟着本页最长的名字(上限 220px,超出省略);发票号整串显示;余量给写了 grow 的操作列,不摊到名称列。窄容器里客户列先收窄再横向滚动。"
      testId="client-table-fit"
    >
      <div className="flex flex-col gap-4">
        <Variant label="窄容器(640px)">
          <div className="w-[640px] max-w-full">
            <ClientTable<InvoiceRow> testId="invoices-fit-narrow" rowKey="id" columns={COLUMNS} rows={ROWS} labels={TABLE_LABELS} pagination={false} mobile="table" />
          </div>
        </Variant>
        <Variant label="宽容器(1100px)· 只有短名字">
          <div className="w-[1100px] max-w-full">
            <ClientTable<InvoiceRow> testId="invoices-fit-short" rowKey="id" columns={COLUMNS} rows={SHORT_ROWS} labels={TABLE_LABELS} pagination={false} mobile="table" />
          </div>
        </Variant>
        <Variant label="宽容器(1100px)· 含超长名字">
          <div className="w-[1100px] max-w-full">
            <ClientTable<InvoiceRow> testId="invoices-fit-wide" rowKey="id" columns={COLUMNS} rows={ROWS} labels={TABLE_LABELS} pagination={false} mobile="table" />
          </div>
        </Variant>
      </div>
    </Demo>
  );
}

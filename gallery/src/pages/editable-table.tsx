import { Button, CompactLayoutProvider, FormGrid } from "@easy-enterprise/ui";
import { FieldInput, FieldInputNumber, FieldSelect, Form, FormField, useServerErrors } from "@easy-enterprise/ui/antd";
import { EditableTable, type EditableColumn, type EditableTableMode } from "@easy-enterprise/ui/table";
import { useEffect, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { EditableCatalogDemo } from "./editable-table-catalog";
import { ControlTextDemo } from "./editable-table-control-text";
import { EditableFitDemo } from "./editable-table-fit";
import { EditableSheetDemo } from "./editable-table-sheet";

/*
 * 可编辑表格 = 表单里的明细表:行值在 antd Form 的 Form.List 里(取值、规则、整表校验、服务端报错回填都归 Form),
 * 表格是 ClientTable,每格编辑器是 FormField + Field* 适配件。手机上每行在编辑面板里编辑。
 * 列按值类型声明 `kind`(物料 `picker`、单位 `select`、数量 `quantity`、金额 `money`),不手写宽度:
 * 每列都有宽时表格用定宽布局,典型 6 列明细在 900px 里不横向滚动,物料列吸收余量。
 */

interface OrderLine {
  sku?: string;
  unit?: string;
  qty?: number | null;
  price?: number | null;
}

const UNITS = [
  { value: "pcs", label: "件" },
  { value: "box", label: "箱" },
  { value: "kg", label: "千克" },
];

const INITIAL: OrderLine[] = [
  { sku: "M-1001 不锈钢螺栓", unit: "box", qty: 20, price: 36 },
  { sku: "M-2040 密封圈", unit: "pcs", qty: 500, price: 0.8 },
  { sku: "", unit: "pcs", qty: null, price: 12 },
];

const amountOf = (line: OrderLine) => (line.qty ?? 0) * (line.price ?? 0);

/** 列定义在组件外:身份稳定,表格列不重建。 */
const COLUMNS: EditableColumn<OrderLine>[] = [
  {
    key: "sku",
    title: "物料",
    required: true,
    kind: "picker",
    mobile: "title",
    editor: (field) => (
      <FormField name={[field.name, "sku"]} label="物料" rules={[{ required: true }]}>
        <FieldInput placeholder="编码或名称" />
      </FormField>
    ),
  },
  {
    key: "unit",
    title: "单位",
    required: true,
    kind: "select",
    render: (value) => UNITS.find((unit) => unit.value === value)?.label ?? "—",
    editor: (field) => (
      <FormField name={[field.name, "unit"]} label="单位" rules={[{ required: true }]}>
        <FieldSelect options={UNITS} />
      </FormField>
    ),
  },
  {
    key: "qty",
    title: "数量",
    required: true,
    kind: "quantity",
    align: "right",
    editor: (field) => (
      <FormField name={[field.name, "qty"]} label="数量" help="按最小包装单位填写" rules={[{ required: true }, { type: "number", min: 1 }]}>
        <FieldInputNumber min={0} />
      </FormField>
    ),
  },
  {
    key: "price",
    title: "单价",
    required: true,
    kind: "money",
    align: "right",
    editor: (field) => (
      <FormField name={[field.name, "price"]} label="单价" rules={[{ required: true }]}>
        <FieldInputNumber min={0} step={0.1} suffix="元/千克" />
      </FormField>
    ),
  },
  {
    key: "amount",
    title: "金额",
    align: "right",
    kind: "money",
    render: (_value, line) => <span className="tabular-nums">{amountOf(line).toFixed(2)}</span>,
  },
];

interface OrderValues {
  lines: OrderLine[];
}

function OrderForm({ testId, mode = "cell" }: { testId: string; mode?: EditableTableMode }) {
  const [form] = Form.useForm<OrderValues>();
  const serverErrors = useServerErrors(form, { focus: false });
  const [saved, setSaved] = useState<number | null>(null);
  return (
    <Form form={form} name={testId} initialValues={{ lines: INITIAL }} onFinish={(values) => setSaved(values.lines.length)}>
      <FormGrid gap="md">
        <EditableTable<OrderLine>
          name="lines"
          columns={COLUMNS}
          mode={mode}
          newRow={() => ({ unit: "pcs" })}
          max={8}
          sortable
          removeConfirm={mode === "row"}
          testId={testId}
        />
        <div className="flex gap-2">
          <Button type="submit" testId={`${testId}-submit`}>
            保存
          </Button>
          <Button variant="outline" onClick={() => serverErrors.setErrors({ "lines[1].qty": "超出可用库存 300" })} testId={`${testId}-server-errors`}>
            模拟服务端报错
          </Button>
        </div>
        {saved !== null ? (
          <p className="text-caption text-ink-faint" data-test-id={`${testId}-saved`}>
            已保存 {saved} 行
          </p>
        ) : null}
      </FormGrid>
    </Form>
  );
}

/** 窄列里的长名字:选中后单行截断「…」,悬停看全文;选择框不变高。 */
const PRODUCTS = [
  { value: "p1", label: "产品甲（EX-33 · 示例造纸有限责任公司第二分厂）" },
  { value: "p2", label: "产品乙（EX-C · 示例制造）" },
];

interface TipLine {
  product?: string;
  qty?: number | null;
}

const TIP_COLUMNS: EditableColumn<TipLine>[] = [
  {
    key: "product",
    title: "产品",
    required: true,
    kind: "select",
    editor: (field) => (
      // 故意演示短下拉列(kind select,124px)里的长产品名截断,悬停看全文(FieldSelect 的 title):只豁免这一列,数量列仍受巡检。
      <div data-align-ignore="control-text-truncated">
        <FormField name={[field.name, "product"]} label="产品" rules={[{ required: true }]}>
          <FieldSelect options={PRODUCTS} testId={`tip-product-${field.name}`} />
        </FormField>
      </div>
    ),
  },
  {
    key: "qty",
    title: "数量",
    required: true,
    kind: "quantity",
    editor: (field) => (
      <FormField name={[field.name, "qty"]} label="数量" rules={[{ required: true }]}>
        <FieldInputNumber testId={`tip-qty-${field.name}`} />
      </FormField>
    ),
  },
];

/** 打开即带两条格内错误(长句):行高不变,悬停 / 聚焦那一格在上方浮出原文。 */
function CellErrorTipForm({ testId }: { testId: string }) {
  const [form] = Form.useForm<{ lines: TipLine[] }>();
  useEffect(() => {
    form.setFields([
      { name: ["lines", 0, "qty"], errors: ["请填写大于 0 的数量，至多 6 位小数"] },
      { name: ["lines", 1, "product"], errors: ["请选择产品"] },
    ]);
  }, [form]);
  return (
    <Form form={form} name={testId} initialValues={{ lines: [{ product: "p1", qty: null }, { qty: 5 }] }}>
      <EditableTable<TipLine> name="lines" columns={TIP_COLUMNS} errorSummary={false} testId={testId} />
    </Form>
  );
}

export default function EditableTablePage() {
  return (
    <div data-gallery-page="editable-table" className="flex flex-col gap-8">
      <Demo
        title="逐格编辑"
        description="支持拖拽排序、行内校验汇总与服务端报错回填。"
        testId="editable-table-cell"
      >
        <OrderForm testId="order-lines-cell" />
      </Demo>
      <Demo
        title="按值类型定宽"
        description="列宽按内容类型自动分配。"
        testId="editable-table-kinds"
      >
        <div className="w-[900px] max-w-full">
          <OrderForm testId="order-lines-kinds" />
        </div>
      </Demo>
      <Demo
        title="格内错误提示"
        description="错误在单元格内提示，不增加行高。"
        testId="editable-table-cell-errors"
      >
        <div className="w-[480px] max-w-full">
          <CellErrorTipForm testId="order-lines-tips" />
        </div>
      </Demo>
      <Demo title="行模式与手机端" description="单行提交取消与删除确认，手机端弹窗逐行编辑。">
        <StateGrid columns={2}>
          <Variant label="行模式">
            <OrderForm testId="order-lines-rowmode" mode="row" />
          </Variant>
          <Variant label="手机卡片">
            <CompactLayoutProvider compact>
              <OrderForm testId="order-lines-phone" />
            </CompactLayoutProvider>
          </Variant>
        </StateGrid>
      </Demo>
      <EditableFitDemo />
      <EditableSheetDemo />
      <ControlTextDemo />
      <EditableCatalogDemo />
    </div>
  );
}

import { EntityPicker, FieldInput, FieldInputNumber, FieldSelect, Form, FormField } from "@easy-enterprise/ui/antd";
import { EditableTable, type EditableColumn } from "@easy-enterprise/ui/table";

import { Demo, Variant } from "../demo";

/*
 * 按内容定宽 + 权重(列 `fit` / `grow`):产品名字短、对外型号长时,列宽跟着格里实际显示的内容走。
 * 「对外型号」`fit`:宽 = 已选值与选项里最宽的一项(夹在 124–320px);「备注」`grow: 2` 拿走多数余量;
 * 「产品」选择器缺省 `grow: 1`。对照组照旧按值类型定宽:型号被截断,产品列占了大半行。
 */

interface Product {
  id: string;
  name: string;
}

const PRODUCTS: Product[] = [
  { id: "p1", name: "产品甲" },
  { id: "p2", name: "产品乙" },
  { id: "p3", name: "通用辅料" },
];

const MODELS = [
  { value: "m1", label: "EX-A 500（25 千克箱装）" },
  { value: "m2", label: "EX-B 300" },
  { value: "m3", label: "EX-C 示例出口型号" },
];

interface PlanLine {
  product?: string;
  model?: string;
  qty?: number | null;
  remark?: string;
}

const INITIAL: PlanLine[] = [
  { product: "p1", model: "m1", qty: 20, remark: "" },
  { product: "p2", model: "m2", qty: 8, remark: "月中发货" },
];

const loadProducts = async (query: string) => PRODUCTS.filter((item) => item.name.includes(query));
const productLabel = (item: Product) => item.name;

/** 表单字段注入 `value` / `onChange`(`FormField` 克隆子元素时给)。 */
function ProductPicker({ value, onChange }: { value?: string | null; onChange?: (value: string | null) => void }) {
  return (
    <EntityPicker<Product>
      load={loadProducts}
      getLabel={productLabel}
      selectedItems={PRODUCTS}
      labels={{ placeholder: "搜索产品" }}
      value={value}
      onChange={(next) => onChange?.(next)}
    />
  );
}

/** 对照组(`fit` 关)的型号列故意被截断(悬停看全文):只在这一列打豁免,别的列仍受巡检。 */
function modelEditor(fit: boolean) {
  const render = (field: { name: number }) => (
    <FormField name={[field.name, "model"]} label="对外型号">
      <FieldSelect options={MODELS} />
    </FormField>
  );
  if (fit) return render;
  return (field: { name: number }) => <div data-align-ignore="control-text-truncated">{render(field)}</div>;
}

function columnsOf(fit: boolean): EditableColumn<PlanLine>[] {
  return [
    {
      key: "product",
      title: "产品",
      kind: "picker",
      mobile: "title",
      editor: (field) => (
        <FormField name={[field.name, "product"]} label="产品">
          <ProductPicker />
        </FormField>
      ),
    },
    {
      key: "model",
      title: "对外型号",
      kind: "select",
      fit,
      editor: modelEditor(fit),
    },
    {
      key: "qty",
      title: "数量",
      kind: "quantity",
      align: "right",
      editor: (field) => (
        <FormField name={[field.name, "qty"]} label="数量">
          <FieldInputNumber min={0} />
        </FormField>
      ),
    },
    {
      key: "remark",
      title: "备注",
      kind: "text",
      grow: fit ? 2 : undefined,
      editor: (field) => (
        <FormField name={[field.name, "remark"]} label="备注">
          <FieldInput />
        </FormField>
      ),
    },
  ];
}

/** 列定义在组件外:身份稳定,表格列不重建。 */
const FIT_COLUMNS = columnsOf(true);
const KIND_COLUMNS = columnsOf(false);

function PlanTable({ testId, columns }: { testId: string; columns: EditableColumn<PlanLine>[] }) {
  return (
    <Form name={testId} initialValues={{ lines: INITIAL }}>
      <EditableTable<PlanLine> name="lines" columns={columns} newRow={() => ({})} testId={testId} />
    </Form>
  );
}

export function EditableFitDemo() {
  return (
    <Demo
      title="按内容定宽 · 权重"
      description="「对外型号」按已选值与选项里最宽的一项定宽,首帧即到位;「备注」按权重 2 分得多数余量。对照组只按值类型定宽:型号被截断,产品列偏宽。"
      testId="editable-table-fit"
    >
      <div className="flex w-[860px] max-w-full flex-col gap-4">
        <Variant label="fit + grow">
          <PlanTable testId="plan-lines-fit" columns={FIT_COLUMNS} />
        </Variant>
        <Variant label="只按值类型">
          <PlanTable testId="plan-lines-kind" columns={KIND_COLUMNS} />
        </Variant>
      </div>
    </Demo>
  );
}

import { FieldInput, FieldInputNumber, FieldSelect, Form, FormField } from "@easy-enterprise/ui/antd";
import { EditableTable, PASTE_REJECT, type EditableColumn, type EditableSummary } from "@easy-enterprise/ui/table";

import { Demo } from "../demo";

/*
 * 表格式编辑(`variant="sheet"`):月度销售计划式明细。网格线、无边框控件、↑↓ / 回车换格、从 Excel 粘贴多格;
 * 产品 / 包装仍是下拉(粘贴时按名字找选项,找不到标「无匹配选项」);同一产品的连续行只显示一次(`repeat: false`);
 * 每个类别一条合计行,末尾总计;行上「在下方插入」。
 */

interface PlanLine {
  section?: string;
  product?: string;
  packaging?: string;
  w1?: number | null;
  w2?: number | null;
  w3?: number | null;
  w4?: number | null;
  remark?: string;
}

const PRODUCTS = [
  { value: "p1", label: "标准件甲" },
  { value: "p2", label: "标准件乙" },
  { value: "p3", label: "通用组件丙" },
];

const PACKAGING = [
  { value: "bag", label: "25 千克箱装" },
  { value: "ton", label: "托盘" },
  { value: "bulk", label: "整车" },
];

const WEEKS = ["w1", "w2", "w3", "w4"] as const;

const INITIAL: PlanLine[] = [
  { section: "标准件", product: "p1", packaging: "bag", w1: 20, w2: 20, w3: 10, w4: 10 },
  { section: "标准件", product: "p1", packaging: "ton", w1: 5, w2: null, w3: 5, w4: null },
  { section: "标准件", product: "p2", packaging: "bag", w1: 8, w2: 8, w3: 8, w4: 8, remark: "月中发货" },
  { section: "组件", product: "p3", packaging: "bulk", w1: 30, w2: 30, w3: 30, w4: 30 },
];

/** 粘贴的名字 → 选项值;找不到拒收。 */
function byLabel(options: { value: string; label: string }[]) {
  return (text: string) => options.find((option) => option.label === text.trim())?.value ?? PASTE_REJECT;
}

const labelOf = (options: { value: string; label: string }[], value: unknown) => options.find((option) => option.value === value)?.label ?? "—";
const total = (line: PlanLine) => WEEKS.reduce((sum, week) => sum + (line[week] ?? 0), 0);
const sumOf = (rows: PlanLine[], pick: (line: PlanLine) => number) => rows.reduce((sum, line) => sum + pick(line), 0);

const weekColumns: EditableColumn<PlanLine>[] = WEEKS.map((week, index) => ({
  key: week,
  title: `第 ${index + 1} 周`,
  kind: "quantity",
  align: "right",
  editor: (field) => (
    <FormField name={[field.name, week]} label={`第 ${index + 1} 周`}>
      <FieldInputNumber min={0} />
    </FormField>
  ),
}));

const COLUMNS: EditableColumn<PlanLine>[] = [
  { key: "section", title: "类别", kind: "select", repeat: false, mobile: "hidden" },
  {
    key: "product",
    title: "产品",
    kind: "picker",
    required: true,
    mobile: "title",
    repeat: false,
    paste: byLabel(PRODUCTS),
    render: (value) => labelOf(PRODUCTS, value),
    editor: (field) => (
      <FormField name={[field.name, "product"]} label="产品" rules={[{ required: true }]}>
        <FieldSelect options={PRODUCTS} showSearch />
      </FormField>
    ),
  },
  {
    key: "packaging",
    title: "包装",
    kind: "select",
    fit: true,
    paste: byLabel(PACKAGING),
    render: (value) => labelOf(PACKAGING, value),
    editor: (field) => (
      <FormField name={[field.name, "packaging"]} label="包装">
        <FieldSelect options={PACKAGING} />
      </FormField>
    ),
  },
  ...weekColumns,
  { key: "qty", title: "计划数量", kind: "quantity", align: "right", render: (_value, line) => <span className="tabular-nums">{total(line)}</span> },
  {
    key: "remark",
    title: "备注",
    kind: "text",
    grow: 2,
    editor: (field) => (
      <FormField name={[field.name, "remark"]} label="备注">
        <FieldInput />
      </FormField>
    ),
  },
];

const numberCell = (value: number) => <span className="w-full text-right tabular-nums">{value}</span>;

const SUMMARY: EditableSummary<PlanLine> = {
  groupBy: (line) => line.section ?? "",
  label: (group) => `${group ?? ""} 合计`,
  total: "总计",
  cells: {
    ...Object.fromEntries(WEEKS.map((week) => [week, (rows: PlanLine[]) => numberCell(sumOf(rows, (line) => line[week] ?? 0))])),
    qty: (rows) => numberCell(sumOf(rows, total)),
  },
};

export function EditableSheetDemo() {
  return (
    <Demo
      title="表格式编辑"
      description="网格线、无边框控件、行高 = 控件高、表头吸顶。↑↓ 换行、回车下移;从 Excel 复制多格粘贴进任一格向右向下填(产品 / 包装按名字找选项,找不到标「无匹配选项」)。同一产品的连续行只显示一次,悬停显示;每个类别一条合计行;行上「在下方插入」。"
      testId="editable-table-sheet"
    >
      <Form name="plan-sheet" initialValues={{ lines: INITIAL }}>
        <EditableTable<PlanLine>
          name="lines"
          columns={COLUMNS}
          variant="sheet"
          summary={SUMMARY}
          insertBelow
          sortable
          max={40}
          newRow={(anchor) => ({ section: anchor?.row.section ?? "标准件" })}
          testId="plan-sheet"
        />
      </Form>
    </Demo>
  );
}

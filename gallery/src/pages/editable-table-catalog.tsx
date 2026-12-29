import { Button, CompactLayoutProvider, FormGrid } from "@easy-enterprise/ui";
import { FieldSelect, type FieldSelectOption, Form, FormField } from "@easy-enterprise/ui/antd";
import { EditableTable, type EditableColumn, type EditableTableMode } from "@easy-enterprise/ui/table";
import { useState } from "react";

import { Demo, Variant } from "../demo";

/*
 * 目录模式(`catalog`):行集合由宿主固定 —— 「工作类型 × 选用方案」这类策略矩阵。没有添加一行 / 删除 / 排序,
 * 值仍在 Form.List 里,随表单保存;每行的方案选择框在下拉里带说明与指标(`description` / `meta`),已选值框只显示名称。
 * 分组标题行表格暂不支持:用「分组」列表达(宿主按业务顺序给行)。
 */

interface PolicyRow {
  work: string;
  group: string;
  title: string;
  plan?: string;
}

const PLANS: FieldSelectOption[] = [
  { value: "fast", label: "快速方案", description: "单据 · 秒级返回", meta: <span className="tabular-nums">92.4%</span> },
  { value: "balanced", label: "均衡方案", description: "单据 + 附件 · 约 10 秒", meta: <span className="tabular-nums">96.1%</span> },
  { value: "careful", label: "严谨方案", description: "逐项复核 · 约 1 分钟", meta: <span className="tabular-nums">98.7%</span> },
];

const INITIAL: PolicyRow[] = [
  { work: "reconcile", group: "对账", title: "月度对账", plan: "balanced" },
  { work: "invoice", group: "开票", title: "开票资料核对", plan: "careful" },
  { work: "remind", group: "催款", title: "逾期提醒", plan: "fast" },
  { work: "archive", group: "归档", title: "合同归档", plan: "fast" },
];

const COLUMNS: EditableColumn<PolicyRow>[] = [
  { key: "group", title: "分组", kind: "select", mobile: "hidden" },
  { key: "title", title: "工作", kind: "picker", mobile: "title" },
  {
    key: "plan",
    title: "选用方案",
    required: true,
    kind: "picker",
    render: (value) => PLANS.find((plan) => plan.value === value)?.label ?? "—",
    editor: (field) => (
      <FormField name={[field.name, "plan"]} label="选用方案" rules={[{ required: true }]}>
        <FieldSelect options={PLANS} testId={`catalog-plan-${field.name}`} />
      </FormField>
    ),
  },
];

function CatalogForm({ testId, mode = "cell" }: { testId: string; mode?: EditableTableMode }) {
  const [form] = Form.useForm<{ rows: PolicyRow[] }>();
  const [saved, setSaved] = useState<string | null>(null);
  return (
    <Form form={form} name={testId} initialValues={{ rows: INITIAL }} onFinish={(values) => setSaved(values.rows.map((row) => `${row.title}:${row.plan}`).join(" · "))}>
      <FormGrid gap="md">
        <EditableTable<PolicyRow> name="rows" columns={COLUMNS} mode={mode} catalog testId={testId} />
        <div className="flex gap-2">
          <Button type="submit" testId={`${testId}-submit`}>
            保存
          </Button>
        </div>
        {saved !== null ? (
          <p className="text-caption text-ink-faint" data-test-id={`${testId}-saved`}>
            已保存:{saved}
          </p>
        ) : null}
      </FormGrid>
    </Form>
  );
}

export function EditableCatalogDemo() {
  return (
    <Demo
      title="目录模式 · 固定行"
      description="行集合固定:没有「添加一行」、行上没有「删除」、没有拖柄;4 行的方案各自可选,下拉里每个方案带说明与指标,保存后行数不变。行模式有「编辑 / 保存 / 取消」;手机卡片的「编辑」打开逐行面板。"
      testId="editable-table-catalog"
    >
      <div className="flex flex-col gap-6">
        <Variant label="逐格编辑(无动作列)">
          <CatalogForm testId="catalog-cell" />
        </Variant>
        <Variant label="行模式">
          <CatalogForm testId="catalog-row" mode="row" />
        </Variant>
        <Variant label="手机卡片(逐行编辑面板)">
          <CompactLayoutProvider compact>
            <CatalogForm testId="catalog-phone" />
          </CompactLayoutProvider>
        </Variant>
      </div>
    </Demo>
  );
}

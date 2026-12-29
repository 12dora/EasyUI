import { FilterBar, type FilterBarChip } from "@easy-enterprise/ui";
import { FieldInput, FieldSelect, Form, FormField } from "@easy-enterprise/ui/antd";
import { SavedFilterBar, useSavedFilters } from "@easy-enterprise/ui/primitives/saved-filters";
import { useState } from "react";

/*
 * 查询表单折叠(FilterBar collapsible + form):antd Form 管值,回车 / 「查询」提交,「重置」回到初始值;
 * 按宽度 1–4 列,收起只留一行,「展开(N)」数收起区里生效的条件;窄屏只留关键字,其余进「筛选」折叠开关。
 * 已保存的搜索连同收起状态一起恢复(SavedFilter.collapsed)。
 */

interface Query {
  keyword?: string;
  status?: string;
  owner?: string;
  region?: string;
  level?: string;
  source?: string;
}

const INITIAL: Query = {};

const STATUS = [
  { value: "pending", label: "待审批" },
  { value: "approved", label: "已通过" },
];
const REGION = [
  { value: "east", label: "华东" },
  { value: "north", label: "华北" },
];
const LEVEL = [
  { value: "a", label: "A 级" },
  { value: "b", label: "B 级" },
];
const SOURCE = [
  { value: "web", label: "官网" },
  { value: "event", label: "展会" },
];

const NAMES: Record<keyof Query, string> = { keyword: "关键字", status: "状态", owner: "负责人", region: "区域", level: "等级", source: "来源" };
const OPTIONS: Partial<Record<keyof Query, readonly { value: string; label: string }[]>> = { status: STATUS, region: REGION, level: LEVEL, source: SOURCE };

function display(key: keyof Query, value: string): string {
  return OPTIONS[key]?.find((option) => option.value === value)?.label ?? value;
}

/** 已提交的查询 → 条件胶囊(键与 FormField name 一致,展开按钮据此计数)。 */
function chipsOf(query: Query, clear: (key: keyof Query) => void): FilterBarChip[] {
  return (Object.keys(NAMES) as (keyof Query)[])
    .filter((key) => query[key])
    .map((key) => ({ key, label: `${NAMES[key]}：${display(key, query[key] ?? "")}`, onClear: () => clear(key) }));
}

export function QueryFilterDemo() {
  const [form] = Form.useForm<Query>();
  const [query, setQuery] = useState<Query>(INITIAL);
  const [collapsed, setCollapsed] = useState(true);
  const saved = useSavedFilters<Query>({ accountId: "demo-user", viewId: "gallery-query-filter" });
  const submit = (values: Query) => setQuery(Object.fromEntries(Object.entries(values).filter(([, value]) => value)) as Query);
  const clear = (key: keyof Query) => {
    form.setFieldValue(key, undefined);
    form.submit();
  };
  return (
    <div className="flex flex-col gap-3">
      <SavedFilterBar
        items={saved.items}
        onApply={(item) => {
          form.setFieldsValue({ ...Object.fromEntries(Object.keys(NAMES).map((key) => [key, undefined])), ...item.query });
          setCollapsed(item.collapsed ?? true);
          form.submit();
        }}
        onSave={(label) => saved.save(label, query, { collapsed })}
        onRemove={(item) => saved.remove(item.id)}
        onRestore={(item, index) => saved.restore(item, index)}
        scope={saved.scope}
        testId="query-saved"
      />
      <Form form={form} initialValues={INITIAL} onFinish={submit}>
        <FilterBar
          collapsible
          collapsed={collapsed}
          onCollapsedChange={setCollapsed}
          form={form}
          onReset={() => setQuery(INITIAL)}
          chips={chipsOf(query, clear)}
          onClearAll={() => {
            form.resetFields();
            setQuery(INITIAL);
          }}
          testId="filter-bar-query"
        >
          <FormField name="keyword" label="关键字">
            <FieldInput placeholder="客户名称 / 编号" />
          </FormField>
          <FormField name="status" label="状态">
            <FieldSelect options={STATUS} allowClear placeholder="全部" />
          </FormField>
          <FormField name="owner" label="负责人">
            <FieldInput placeholder="姓名" />
          </FormField>
          <FormField name="region" label="区域">
            <FieldSelect options={REGION} allowClear placeholder="全部" />
          </FormField>
          <FormField name="level" label="等级">
            <FieldSelect options={LEVEL} allowClear placeholder="全部" />
          </FormField>
          <FormField name="source" label="来源">
            <FieldSelect options={SOURCE} allowClear placeholder="全部" />
          </FormField>
        </FilterBar>
      </Form>
    </div>
  );
}

import { FormGrid } from "@easy-enterprise/ui";
import {
  FieldCascader,
  FieldGroup,
  FieldInput,
  FieldMentions,
  FieldSelect,
  FieldTimeRangePicker,
  Form,
  FormField,
  getMentions,
  type FieldCascaderOption,
} from "@easy-enterprise/ui/antd";
import { useState } from "react";

import { Demo, Variant } from "../demo";

/* subject 同 FieldSelect 选项:各节点按自己的拼音 / 首字母命中,不必每级都给(「华北」未给,搜「bj」仍命中「华北 / 北京」)。 */
const AREAS: FieldCascaderOption[] = [
  {
    value: "east",
    label: "华东",
    subject: { name: "华东", namePinyin: "huadong", namePinyinInitials: "hd" },
    children: [
      { value: "shanghai", label: "上海", subject: { name: "上海", namePinyin: "shanghai", namePinyinInitials: "sh" } },
      { value: "hangzhou", label: "杭州", subject: { name: "杭州", namePinyin: "hangzhou", namePinyinInitials: "hz" } },
    ],
  },
  {
    value: "north",
    label: "华北",
    children: [{ value: "beijing", label: "北京", subject: { name: "北京", namePinyin: "beijing", namePinyinInitials: "bj" } }],
  },
];

const PEOPLE = [
  { value: "wangxiaoming", label: "王小明", subject: { name: "王小明", namePinyin: "wangxiaoming", namePinyinInitials: "wxm" } },
  { value: "zhangsan", label: "张三" },
];

const CURRENCIES = [
  { value: "CNY", label: "人民币" },
  { value: "USD", label: "美元" },
];

interface Cost {
  amount: string;
  currency: string;
}

/* 一个字段值(金额 + 币种)由两个控件共同编辑:FormField 注入 value / onChange,FieldGroup 只管边框相接。 */
function CostControl({ value, onChange }: { value?: Cost; onChange?: (next: Cost) => void }) {
  const current = value ?? { amount: "", currency: "CNY" };
  return (
    <FieldGroup testId="demo-cost">
      <FieldInput testId="demo-cost-amount" inputMode="decimal" value={current.amount} onChange={(event) => onChange?.({ ...current, amount: event.target.value })} />
      <FieldSelect
        testId="demo-cost-currency"
        aria-label="币种"
        value={current.currency}
        options={CURRENCIES}
        popupMatchSelectWidth={false}
        onChange={(currency) => onChange?.({ ...current, currency })}
      />
    </FieldGroup>
  );
}

/* 补齐 antd 的字段:通用级联 / 提及输入 / 时间区间,以及边框相接的控件组。 */
export function AntdGapFieldsDemo() {
  const [form] = Form.useForm();
  const note = Form.useWatch("note", form) as string | undefined;
  const [lazy, setLazy] = useState<FieldCascaderOption[]>([{ value: "cn", label: "中国", isLeaf: false }]);
  const loadChildren = (selected: FieldCascaderOption[]) => {
    const target = selected[selected.length - 1];
    if (!target) return;
    setLazy((tree) => tree.map((node) => (node.value === target.value ? { ...node, children: [{ value: "sh", label: "上海", isLeaf: true }], isLeaf: false } : node)));
  };
  return (
    <Demo title="级联、提及、时间区间、控件组" description="FieldCascader / FieldMentions / FieldTimeRangePicker / FieldGroup,都在 FormField 里,Form 取自 @easy-enterprise/ui/antd。">
      <Form
        form={form}
        name="demo-gap-fields"
        layout="vertical"
        initialValues={{ area: ["east", "hangzhou"], hours: ["09:00", "18:00"], night: ["22:00", "06:00"], cost: { amount: "1280", currency: "CNY" }, note: "请 @王小明 跟进" }}
      >
        <FormGrid>
          <FormField name="area" label="区域">
            <FieldCascader testId="demo-cascader" options={AREAS} showSearch displayRender={(labels) => labels.map(String).join(" › ")} />
          </FormField>
          <FormField name="areas" label="区域(多选,任一层级)">
            <FieldCascader testId="demo-cascader-multi" options={AREAS} multiple maxTagCount="responsive" />
          </FormField>
          <FormField name="areasParent" label="区域(子级全选折成父级)">
            <FieldCascader testId="demo-cascader-parent" options={AREAS} multiple showCheckedStrategy="parent" showSearch />
          </FormField>
          <FormField name="lazy" label="异步加载">
            <FieldCascader testId="demo-cascader-lazy" options={lazy} loadData={loadChildren} changeOnSelect />
          </FormField>
          <FormField name="hours" label="营业时间">
            <FieldTimeRangePicker testId="demo-time-range" minuteStep={15} />
          </FormField>
          <FormField name="shift" label="班次(含秒、禁用夜间)">
            <FieldTimeRangePicker
              testId="demo-time-range-seconds"
              format="HH:mm:ss"
              hourStep={2}
              secondStep={15}
              disabledTime={() => ({ disabledHours: () => [0, 1, 2, 3, 4, 5] })}
            />
          </FormField>
          <FormField name="night" label="夜班(跨日,保留选择顺序)">
            <FieldTimeRangePicker testId="demo-time-range-night" order={false} />
          </FormField>
          <FormField name="cost" label="运费" span={2} minSpan={1}>
            <CostControl />
          </FormField>
          <FormField name="note" label="备注">
            <FieldMentions testId="demo-mentions" options={PEOPLE} />
          </FormField>
        </FormGrid>
        <p className="text-caption text-ink-soft" data-test-id="demo-mentions-parsed">已提及:{getMentions(note ?? "").map((mention) => mention.value).join("、") || "无"}</p>
      </Form>
      <Variant label="禁用(Form disabled)">
        <Form name="demo-gap-fields-disabled" layout="vertical" disabled initialValues={{ area: ["east", "shanghai"], hours: ["09:00", "18:00"] }}>
          <FormGrid>
            <FormField name="area" label="区域">
              <FieldCascader testId="demo-cascader-disabled" options={AREAS} />
            </FormField>
            <FormField name="hours" label="营业时间">
              <FieldTimeRangePicker testId="demo-time-range-disabled" />
            </FormField>
          </FormGrid>
        </Form>
      </Variant>
    </Demo>
  );
}

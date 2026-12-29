import { ControlText, Field, Input, TruncatedText } from "@easy-enterprise/ui";
import { FieldSelect, Form, FormField } from "@easy-enterprise/ui/antd";
import { EditableTable, type EditableColumn } from "@easy-enterprise/ui/table";

import { Demo, StateGrid, Variant } from "../demo";

/*
 * 混合列:同一列里有的行是下拉、有的行是固定文字。编辑器按行返回 `ControlText`,文字占一个控件高、
 * 垂直居中,起点与下拉里的文字对齐;不必把整列设成 `cell: "display"`。
 */

interface PackLine {
  product: string;
  fixed?: string;
  packaging?: string;
}

const PACKAGING = [
  { value: "bag", label: "25 千克箱装" },
  { value: "ton", label: "托盘" },
];

const INITIAL: PackLine[] = [
  { product: "标准件 A", packaging: "bag" },
  { product: "散装 B", fixed: "按净重" },
  { product: "标准件 C", packaging: "ton" },
];

function PackagingCell({ name }: { name: number }) {
  const fixed = Form.useWatch(["lines", name, "fixed"]) as string | undefined;
  if (fixed) return <ControlText testId={`control-text-fixed-${name}`}>{fixed}</ControlText>;
  return (
    <FormField name={[name, "packaging"]} label="包装">
      <FieldSelect options={PACKAGING} testId={`control-text-packaging-${name}`} />
    </FormField>
  );
}

const COLUMNS: EditableColumn<PackLine>[] = [
  { key: "product", title: "产品", kind: "picker", mobile: "title" },
  // 「25 千克箱装」超过短下拉列缺省宽(124px,放 4 个汉字):按内容定宽,不截断。
  { key: "packaging", title: "包装", kind: "select", fit: true, editor: (field) => <PackagingCell name={field.name} /> },
];

function MixedColumnTable() {
  const [form] = Form.useForm<{ lines: PackLine[] }>();
  return (
    <Form form={form} name="control-text-lines" initialValues={{ lines: INITIAL }}>
      <div className="w-[420px] max-w-full">
        <EditableTable<PackLine> name="lines" columns={COLUMNS} testId="control-text-table" />
      </div>
    </Form>
  );
}

export function ControlTextDemo() {
  return (
    <Demo
      title="混合列 · 只读文字"
      description="ControlText 与同行控件同高、垂直居中,文字起点与控件内文字对齐。编辑器按行返回它,同一列可以一行下拉、一行固定文字。"
      testId="control-text-demo"
    >
      <StateGrid columns={2}>
        <Variant label="EditableTable 混合列">
          <MixedColumnTable />
        </Variant>
        <Variant label="表单行 · md / sm / 长文字">
          <div className="ui-stack">
            <Field label="名称">
              <Input defaultValue="示例" aria-label="名称" />
            </Field>
            <Field label="按净重">
              <ControlText testId="control-text-md">按净重</ControlText>
            </Field>
            <Field label="按净重(sm)" size="sm">
              <ControlText size="sm" testId="control-text-sm">
                按净重
              </ControlText>
            </Field>
            <div className="w-40">
              <ControlText testId="control-text-truncate">
                <TruncatedText>这是一段很长的只读文字，超出宽度时单行省略</TruncatedText>
              </ControlText>
            </div>
          </div>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

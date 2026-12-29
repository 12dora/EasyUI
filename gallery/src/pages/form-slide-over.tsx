import { Button, FormGrid, Switch } from "@easy-enterprise/ui";
import { FieldDatePicker, FieldInput, FieldInputNumber, FieldSelect, FieldTextArea, Form, FormDialog, FormField, FormSlideOver } from "@easy-enterprise/ui/antd";
import { useState } from "react";

import { Demo } from "../demo";

/*
 * 滑窗表单:新增 / 编辑一条术语。演示的「服务端」认为编码 TERM-001 已被占用(报错挂到「编码」上),
 * 名称含「失败」时整体失败(原因放在表单顶部)。有改动时取消 / × / Esc 先问是否放弃。
 */

interface TermValues {
  code: string;
  name: string;
  category: string;
  weight: number | null;
  note?: string;
}

const CATEGORIES = [
  { value: "material", label: "原料" },
  { value: "process", label: "工艺" },
  { value: "application", label: "应用" },
];

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

/** 宿主请求层抛出的错误形状(状态码 + 字段 + 服务端整句)。 */
function requestError(fields: Record<string, unknown>): Error {
  return Object.assign(new Error("request failed"), fields);
}

async function saveTerm(values: TermValues): Promise<void> {
  await wait(700);
  if (values.code === "TERM-001") throw requestError({ status: 409, field: "code", detail: "编码已存在，换一个编码后再保存" });
  if (values.name.includes("失败")) throw requestError({ status: 503, code: "UPSTREAM_DOWN" });
}

function TermFields() {
  return (
    <FormGrid>
      <FormField name="code" label="编码" rules={[{ required: true }]}>
        <FieldInput testId="gallery-fso-code" />
      </FormField>
      <FormField name="category" label="分类" rules={[{ required: true }]}>
        <FieldSelect options={CATEGORIES} />
      </FormField>
      <FormField name="name" label="名称" rules={[{ required: true }]} span="full">
        <FieldInput testId="gallery-fso-name" />
      </FormField>
      <FormField name="weight" label="检索权重">
        <FieldInputNumber min={0} max={10} />
      </FormField>
      <FormField name="note" label="备注" span="full">
        <FieldTextArea rows={3} />
      </FormField>
    </FormGrid>
  );
}

interface DunningValues {
  customer: string;
  dueBefore: unknown;
}

async function generateDunning(): Promise<void> {
  await wait(500);
}

/** 动作类的短表单:2 个字段 → 居中紧凑对话框(`FormDialog`),标题与主按钮共用同一句动词。 */
function DunningDemo() {
  const [form] = Form.useForm<DunningValues>();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Demo title="动作对话框" description="≤ 3 个短字段的动作用 FormDialog(mode=&quot;action&quot;):标题与主按钮都是「生成催款函」,不开整高侧滑窗。">
        <Button onClick={() => setOpen(true)} testId="gallery-fd-open">
          生成催款函
        </Button>
      </Demo>
      <FormDialog<DunningValues>
        open={open}
        onClose={() => setOpen(false)}
        mode="action"
        title="生成催款函"
        form={form}
        initialValues={{ customer: "示例客户" }}
        onSubmit={generateDunning}
        testId="gallery-fd"
      >
        <FormGrid>
          <FormField name="customer" label="客户" rules={[{ required: true }]} span="full">
            <FieldInput testId="gallery-fd-customer" />
          </FormField>
          <FormField name="dueBefore" label="截止日期">
            <FieldDatePicker />
          </FormField>
        </FormGrid>
      </FormDialog>
    </>
  );
}

export default function FormSlideOverPage() {
  const [form] = Form.useForm<TermValues>();
  const [open, setOpen] = useState(false);
  const [keepOpen, setKeepOpen] = useState(false);
  return (
    <div data-gallery-page="form-slide-over" className="flex flex-col gap-8">
      <Demo title="新建术语" description="mode=&quot;create&quot; 标题推导为「新建术语」、主按钮「保存」;编码填 TERM-001 看字段报错,名称含「失败」看顶部报错;改动后取消会先确认。">
        <Button variant="primary" onClick={() => setOpen(true)} testId="gallery-fso-open">
          新建术语
        </Button>
      </Demo>
      <FormSlideOver<TermValues>
        open={open}
        onClose={() => setOpen(false)}
        mode="create"
        title="术语"
        description="术语表 · 热管散热器"
        form={form}
        initialValues={{ code: "", name: "热管散热器", category: "material", weight: 5 }}
        errorCopy={{ fallback: "保存失败，稍后重试", known: { UPSTREAM_DOWN: "术语服务暂不可用，稍后重试" } }}
        onSubmit={async (values) => {
          await saveTerm(values);
          return keepOpen ? { message: "已保存，可继续新增", then: "stay" } : undefined;
        }}
        footerStart={<Switch label="保存后继续新增" checked={keepOpen} onChange={setKeepOpen} />}
        testId="gallery-fso"
      >
        <TermFields />
      </FormSlideOver>
      <DunningDemo />
    </div>
  );
}

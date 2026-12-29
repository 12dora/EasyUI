import { Card, CardBody, FormGrid, InlineNotice, UnsavedChangesProvider } from "@easy-enterprise/ui";
import { FieldInput, FieldSelect, FieldTextArea, FormField, StepsForm, type ServerFieldError } from "@easy-enterprise/ui/antd";
import { useState } from "react";

import { Demo } from "../demo";

/*
 * 分步表单:每步一个 antd Form,下一步先校验本步;最后提交合并各步的值。
 * 演示的「服务端」认为编码 PRJ-001 已被占用,并额外返回一条表单里没有的字段报错(落到 unmatched)。
 */

interface ProjectValues {
  code?: string;
  name?: string;
  owner?: string;
  phone?: string;
  level?: string;
  note?: string;
}

const LEVELS = [
  { value: "normal", label: "普通" },
  { value: "urgent", label: "加急" },
];

const TAKEN_CODE = "PRJ-001";

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

/** 演示用服务端:编码重复时返回字段报错。 */
async function createProject(values: ProjectValues): Promise<ServerFieldError[] | null> {
  await wait(600);
  if (values.code !== TAKEN_CODE) return null;
  return [
    { field: "code", message: "编码已存在" },
    { field: "approver", message: "审批人已停用" },
  ];
}

function BaseStep() {
  return (
    <FormGrid>
      <FormField name="code" label="项目编码" help="提交后不可修改" rules={[{ required: true }, { max: 16 }]} testId="steps-form-code">
        <FieldInput />
      </FormField>
      <FormField name="name" label="项目名称" rules={[{ required: true }]} testId="steps-form-name">
        <FieldInput />
      </FormField>
    </FormGrid>
  );
}

function ContactStep() {
  return (
    <FormGrid>
      <FormField name="owner" label="负责人" rules={[{ required: true }]} testId="steps-form-owner">
        <FieldInput />
      </FormField>
      <FormField name="phone" label="联系电话" rules={[{ pattern: /^1\d{10}$/, message: "请输入 11 位手机号" }]} testId="steps-form-phone">
        <FieldInput inputMode="tel" />
      </FormField>
    </FormGrid>
  );
}

function ConfirmStep() {
  return (
    <FormGrid>
      <FormField name="level" label="优先级" rules={[{ required: true }]} testId="steps-form-level">
        <FieldSelect options={LEVELS} />
      </FormField>
      <FormField name="note" label="备注" span="full" testId="steps-form-note">
        <FieldTextArea rows={3} />
      </FormField>
    </FormGrid>
  );
}

function ProjectWizard() {
  const [unmatched, setUnmatched] = useState<ServerFieldError[]>([]);
  const [saved, setSaved] = useState<ProjectValues | null>(null);
  return (
    <div className="ui-stack max-w-xl">
      {unmatched.length > 0 && (
        <InlineNotice tone="error" message={unmatched.map((error) => error.message).join("；")} testId="steps-form-unmatched" />
      )}
      <Card>
        <CardBody>
          <StepsForm<ProjectValues>
            footerPlacement="card"
            testId="steps-form"
            onFinish={async (values, { setErrors }) => {
              setSaved(null);
              const errors = await createProject(values);
              if (!errors) {
                setUnmatched([]);
                setSaved(values);
                return;
              }
              setUnmatched(setErrors(errors).unmatched);
              return false;
            }}
          >
            <StepsForm.Step<ProjectValues> name="base" title="基本信息" initialValues={{ code: TAKEN_CODE }}>
              <BaseStep />
            </StepsForm.Step>
            <StepsForm.Step<ProjectValues> name="contact" title="联系人" description="可稍后补充电话">
              <ContactStep />
            </StepsForm.Step>
            <StepsForm.Step<ProjectValues> name="confirm" title="确认提交" initialValues={{ level: "normal" }}>
              <ConfirmStep />
            </StepsForm.Step>
          </StepsForm>
        </CardBody>
      </Card>
      {saved && (
        <p className="text-caption text-ink-soft" data-test-id="steps-form-saved">
          已创建：{saved.code} · {saved.name}
        </p>
      )}
    </div>
  );
}

export default function StepsFormPage() {
  return (
    <div data-gallery-page="steps-form" className="flex flex-col gap-8">
      <Demo
        title="分步表单 StepsForm"
        description="下一步先校验本步;最后提交时服务端说第一步的编码 PRJ-001 已存在 —— 自动跳回第一步并在字段与错误汇总里显示,改编码后再提交即可。窄屏时步骤条换成一行步序。"
        testId="steps-form-demo"
      >
        <UnsavedChangesProvider>
          <ProjectWizard />
        </UnsavedChangesProvider>
      </Demo>
    </div>
  );
}

import { Button, FormGrid } from "@easy-enterprise/ui";
import { FieldInput, FieldInputNumber, FieldSegmented, FieldSelect, FieldSwitch, Form, FormField, type ServerFieldError, useServerErrors } from "@easy-enterprise/ui/antd";
import { useEffect, useState } from "react";

import { Demo } from "../demo";
import { AntdFormSummaryDemo } from "./fields-antd-form-summary";

/*
 * 表单 = antd Form + 库字段(FormField):取值、规则、联动、服务端报错回填归 antd Form,
 * 标签、必填星号、help 说明、错误文字归库的 Field。字段里不写 error,也不再包带样式的 Form.Item。
 * 保存型的开关 = FormField label + 不带文字的 FieldSwitch:开关在与输入框同高的控件槽里垂直居中,右侧跟「开启 / 关闭」。
 */

type Channel = "email" | "sms";

const CHANNELS = [
  { value: "email", label: "邮件" },
  { value: "sms", label: "短信" },
] as const;

const LEVELS = [
  { value: "normal", label: "普通" },
  { value: "urgent", label: "紧急" },
];

interface RuleValues {
  name?: string;
  level?: string;
  channel: Channel;
  email?: string;
  minQty?: number;
  maxQty?: number;
  enabled: boolean;
}

const INITIAL: RuleValues = { channel: "email", enabled: true };

/** 演示用的服务端返回:一项对应表单字段,一项表单里没有(落到 unmatched)。 */
const SERVER_ERRORS: ServerFieldError[] = [
  { field: "name", message: "名称已存在" },
  { field: "approver", message: "审批人已停用" },
];

export function AntdFormChoiceDemo() {
  return (
    <>
      <AntdFormMainDemo />
      <AntdFormSummaryDemo />
      <TrailingRowDemo />
    </>
  );
}

function AntdFormMainDemo() {
  const [form] = Form.useForm<RuleValues>();
  const serverErrors = useServerErrors(form);
  const [disabled, setDisabled] = useState(false);
  const [unmatched, setUnmatched] = useState<ServerFieldError[]>([]);
  const [saved, setSaved] = useState<RuleValues | null>(null);
  const channel = Form.useWatch("channel", form);

  return (
    <Demo
      title="antd Form + FormField"
      description="必填由 rules 推出、文案按语言(「规则名称为必填项」);邮件方式才出现邮箱(联动);最大数量依赖最小数量重新校验;「模拟服务端报错」用 useServerErrors 回填并聚焦第一个出错字段。"
      testId="antd-form-demo"
    >
      <div className="ui-stack max-w-md">
        <FieldSwitch label="禁用整个表单" checked={disabled} onChange={setDisabled} testId="antd-form-disabled" />
        <Form<RuleValues> form={form} name="notify-rule" disabled={disabled} initialValues={INITIAL} onFinish={setSaved} className="ui-stack">
          <FormField name="name" label="规则名称" help="在通知标题中展示,同一部门内不可重名" rules={[{ required: true }, { max: 20 }]} testId="antd-form-name">
            <FieldInput testId="antd-form-name-input" />
          </FormField>
          <FormField name="level" label="级别" rules={[{ required: true, message: "请选择级别" }]} testId="antd-form-level">
            <FieldSelect options={LEVELS} placeholder="请选择" testId="antd-form-level-input" />
          </FormField>
          <FormField name="channel" label="通知方式" testId="antd-form-channel">
            <FieldSegmented<Channel> aria-label="通知方式" options={CHANNELS} block testId="antd-form-channel-input" />
          </FormField>
          {channel === "email" ? (
            <FormField name="email" label="邮箱" rules={[{ required: true }, { type: "email" }]} testId="antd-form-email">
              <FieldInput testId="antd-form-email-input" />
            </FormField>
          ) : null}
          <QtyRangeFields />
          <FormField name="enabled" label="启用" testId="antd-form-enabled-field">
            <FieldSwitch testId="antd-form-enabled" />
          </FormField>
          <div className="flex gap-2">
            <Button type="submit" testId="antd-form-submit">
              保存
            </Button>
            <Button variant="outline" onClick={() => setUnmatched(serverErrors.setErrors(SERVER_ERRORS).unmatched)} testId="antd-form-server-errors">
              模拟服务端报错
            </Button>
          </div>
        </Form>
        {unmatched.length > 0 ? (
          <p className="text-caption text-ink-soft" data-test-id="antd-form-unmatched">
            未对应字段的报错:{unmatched.map((error) => error.message).join("、")}
          </p>
        ) : null}
        {saved ? (
          <p className="text-caption text-ink-faint" data-test-id="antd-form-saved">
            已保存:{saved.name} · {saved.channel === "email" ? "邮件" : "短信"} · {saved.enabled ? "启用" : "停用"}
          </p>
        ) : null}
      </div>
    </Demo>
  );
}

/** 联动校验:最大数量依赖最小数量,改最小数量时最大数量重新校验。带单位的数字缺省 1 列,两个并排落在同一套列线上。 */
function QtyRangeFields() {
  return (
    <FormGrid>
      <FormField name="minQty" label="最小数量" testId="antd-form-min">
        <FieldInputNumber min={0} unit="件" testId="antd-form-min-input" />
      </FormField>
      <FormField
        name="maxQty"
        label="最大数量"
        dependencies={["minQty"]}
        rules={[
          ({ getFieldValue }) => ({
            validator: (_, value?: number | null) => {
              // 清空的 InputNumber 给 null,不是 undefined。
              const min = getFieldValue("minQty") as number | null | undefined;
              return value == null || min == null || value >= min ? Promise.resolve() : Promise.reject(new Error("不能小于最小数量"));
            },
          }),
        ]}
        testId="antd-form-max"
      >
        <FieldInputNumber min={0} unit="件" testId="antd-form-max-input" />
      </FormField>
    </FormGrid>
  );
}

/**
 * 字段后面跟手写按钮行(不是 ActionRow):库在 `<form>` 里给字段后紧跟的内容留分组间距(`--ui-gap-lg`),
 * 输入框和按钮行之间不会零间距;校验失败时那行 18px 的错误说明也不会贴在按钮上。左边「空闲」、右边「校验失败」两种状态都进对齐巡检(`field-action-gap`)。
 */
function TrailingRowDemo() {
  return (
    <Demo
      title="字段 + 手写按钮行"
      description="表单里字段后面紧跟一行手写的按钮(链接按钮 + 主按钮):按钮行与字段之间固定留一档分组间距,空闲和校验失败都一样,不必给表单加 ui-stack、也不必手写 mt。"
      testId="antd-form-trailing-row-demo"
    >
      <div className="grid max-w-xl grid-cols-1 gap-6 sm:grid-cols-2">
        <TrailingRowForm name="trailing-idle" testId="antd-form-trailing-idle" />
        <TrailingRowForm name="trailing-error" testId="antd-form-trailing-error" validateOnMount />
      </div>
    </Demo>
  );
}

function TrailingRowForm({ name, testId, validateOnMount = false }: { name: string; testId: string; validateOnMount?: boolean }) {
  const [form] = Form.useForm<{ amount?: number }>();
  useEffect(() => {
    // 模拟「空提交」:挂载后校验一次,错误说明就出现在字段下面。
    if (validateOnMount) form.validateFields().catch(() => undefined);
  }, [form, validateOnMount]);
  return (
    <Form<{ amount?: number }> form={form} name={name} layout="vertical" onFinish={() => undefined} className="w-64" data-test-id={testId}>
      <FormField name="amount" label="金额" rules={[{ required: true, message: "请填写金额" }]} testId={`${testId}-amount`}>
        <FieldInputNumber kind="money" controls={false} testId={`${testId}-amount-input`} />
      </FormField>
      <div className="flex items-center justify-between gap-2" data-test-id={`${testId}-row`}>
        <Button variant="link" size="sm" onClick={() => form.resetFields()} testId={`${testId}-reset`}>
          恢复自动
        </Button>
        <Button type="submit" size="sm" testId={`${testId}-submit`}>
          登记金额
        </Button>
      </div>
    </Form>
  );
}

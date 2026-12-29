import { Button, FormErrorSummary } from "@easy-enterprise/ui";
import { FieldInput, Form, FormField, useFormErrorSummary, useServerErrors } from "@easy-enterprise/ui/antd";

import { Demo } from "../demo";

/*
 * 隐藏字段(FormField hidden)与可见字段同时校验失败:antd 的 scrollToFirstError 会先撞上没有 DOM 的隐藏字段而空操作。
 * useFormErrorSummary 跳过它:焦点落在第一个可见出错字段,汇总列出两条(隐藏的是纯文字,点可见的一条滚到该字段);
 * 只有隐藏字段出错时(清空名称后再提交),焦点落到汇总标题。
 */

interface TicketValues {
  token?: string;
  title?: string;
}

export function AntdFormSummaryDemo() {
  const [form] = Form.useForm<TicketValues>();
  const failure = useFormErrorSummary(form);
  const serverErrors = useServerErrors(form);

  function simulateServerErrors() {
    serverErrors.setErrors({ token: "令牌已被吊销", title: "标题已存在" });
    failure.show();
  }

  return (
    <Demo
      title="useFormErrorSummary · 隐藏字段 + 可见字段同时出错"
      description="访问令牌是 FormField hidden(没有行内位置),标题是可见字段。提交:焦点落在标题,汇总两条;点「标题」条目回到字段。填好标题再提交:只剩隐藏字段,焦点落到汇总标题。「模拟服务端报错」用 useServerErrors 回填后调 show()。"
      testId="antd-form-summary-demo"
    >
      <div className="ui-stack max-w-md">
        <FormErrorSummary title="请修正以下问题" testId="antd-form-summary" {...failure.summaryProps} />
        <Form<TicketValues>
          form={form}
          name="ticket-summary"
          onFinishFailed={failure.onFinishFailed}
          onFieldsChange={failure.onFieldsChange}
          className="ui-stack"
        >
          <FormField hidden name="token" label="访问令牌" rules={[{ required: true }]} />
          <FormField name="title" label="标题" rules={[{ required: true }]} testId="antd-form-summary-title">
            <FieldInput testId="antd-form-summary-title-input" />
          </FormField>
          <div className="flex gap-2">
            <Button type="submit" testId="antd-form-summary-submit">
              提交
            </Button>
            <Button variant="outline" onClick={simulateServerErrors} testId="antd-form-summary-server">
              模拟服务端报错
            </Button>
          </div>
        </Form>
      </div>
    </Demo>
  );
}

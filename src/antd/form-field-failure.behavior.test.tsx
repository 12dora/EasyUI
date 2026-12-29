// @vitest-environment happy-dom
/**
 * 用户风险:隐藏字段(`FormField hidden`)校验失败 —— 汇总里看不到它、`scrollToFirstError` 先试图滚向它(没有 DOM,空操作)
 * 而跳过后面真正可见的出错字段。钉住 useFormErrorSummary:汇总列出隐藏字段的文案(标签取 hidden 的 label),
 * 滚动 / 聚焦落在第一个可见出错字段;服务端对隐藏字段的报错只进字段 / 汇总(不再在 unmatched);只有隐藏字段失败时焦点落到汇总标题。
 */
import { Form, type FormInstance } from "antd";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, fill, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { FormErrorSummary } from "../primitives/form-error-summary";
import { FieldInput } from "./field-adapter-input";
import { FormField } from "./form-field";
import { useFormErrorSummary, type FormErrorSummaryController } from "./form-field-failure";
import { useServerErrors, type ServerErrorsController } from "./form-field-server-errors";
import { EasyAntdProviderZh } from "./provider-zh";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

interface Handles {
  form: FormInstance | null;
  failure: FormErrorSummaryController | null;
  server: ServerErrorsController | null;
}

/** 隐藏字段排在最前(表单顺序第一),可见字段在后:antd 原生 scrollToFirstError 会先撞上隐藏字段。 */
function Harness({ handles, visibleRules = true, tokenMessage = "令牌已失效" }: { handles: Handles; visibleRules?: boolean; tokenMessage?: string | null }) {
  const [form] = Form.useForm();
  const failure = useFormErrorSummary(form);
  const server = useServerErrors(form);
  handles.form = form;
  handles.failure = failure;
  handles.server = server;
  return (
    <EasyAntdProviderZh layer={false}>
      <FormErrorSummary title="请修正以下问题" testId="summary" {...failure.summaryProps} />
      <Form form={form} name="demo" onFinishFailed={failure.onFinishFailed} onFieldsChange={failure.onFieldsChange}>
        <FormField hidden name="token" label="访问令牌" rules={[tokenMessage === null ? { required: true } : { required: true, message: tokenMessage }]} />
        <FormField name="title" label="名称" rules={visibleRules ? [{ required: true, message: "请填写名称" }] : undefined} testId="title-field">
          <FieldInput testId="title" />
        </FormField>
        <button type="button" data-test-id="submit" onClick={() => form.submit()}>
          提交
        </button>
      </Form>
    </EasyAntdProviderZh>
  );
}

async function submit(host: HTMLElement): Promise<void> {
  await click(byTestId(host, "submit"));
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

describe("useFormErrorSummary · 隐藏字段", () => {
  it("隐藏与可见字段都校验失败:滚动 / 聚焦落在可见字段,汇总两条都列出(隐藏的带标签、纯文字)", async () => {
    const handles: Handles = { form: null, failure: null, server: null };
    view = await mount(<Harness handles={handles} />);
    const scroll = vi.spyOn(handles.form as FormInstance, "scrollToField");
    await submit(view.host);
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(scroll.mock.calls[0]?.[0]).toEqual(["title"]);
    expect(document.activeElement).toBe(byTestId(view.host, "title"));
    const items = view.host.querySelectorAll("[data-part='form-error-summary'] [data-part='item']");
    expect(Array.from(items, (item) => item.textContent)).toEqual(["访问令牌 令牌已失效", "请填写名称"]);
    expect(items[0]?.querySelector("button")).toBeNull();
    expect(items[1]?.querySelector("button")).not.toBeNull();
  });

  it("点汇总里可见字段的条目:滚到并聚焦它", async () => {
    const handles: Handles = { form: null, failure: null, server: null };
    view = await mount(<Harness handles={handles} />);
    await submit(view.host);
    await act(async () => (byTestId(view.host, "title") as HTMLInputElement).blur());
    const link = view.host.querySelector<HTMLElement>("[data-part='form-error-summary'] [data-part='link']");
    await click(link as HTMLElement);
    expect(document.activeElement).toBe(byTestId(view.host, "title"));
  });

  it("只有隐藏字段失败:不滚动,汇总仍列出且标题拿到焦点(无字段可去);改对后从汇总消失", async () => {
    const handles: Handles = { form: null, failure: null, server: null };
    view = await mount(<Harness handles={handles} visibleRules={false} />);
    const scroll = vi.spyOn(handles.form as FormInstance, "scrollToField");
    await submit(view.host);
    expect(scroll).not.toHaveBeenCalled();
    expect(view.host.querySelector("[data-part='form-error-summary']")?.textContent).toContain("访问令牌 令牌已失效");
    expect(document.activeElement).toBe(view.host.querySelector("[data-part='form-error-summary'] [data-part='title']"));
    await act(async () => {
      handles.form?.setFieldValue("token", "t1");
      await handles.form?.validateFields().catch(() => undefined);
    });
    expect(view.host.querySelector("[data-part='form-error-summary']")).toBeNull();
  });

  it("默认文案已含字段名:汇总条目不再重复加粗前缀", async () => {
    const handles: Handles = { form: null, failure: null, server: null };
    view = await mount(<Harness handles={handles} visibleRules={false} tokenMessage={null} />);
    await submit(view.host);
    const item = view.host.querySelector("[data-part='form-error-summary'] [data-part='item']");
    expect(item?.textContent).toBe("访问令牌为必填项");
    expect(item?.querySelector("[data-part='label']")).toBeNull();
  });

  it("服务端对隐藏字段的报错:只写进字段,不在 unmatched;show() 后进汇总;焦点留在可见字段", async () => {
    const handles: Handles = { form: null, failure: null, server: null };
    view = await mount(<Harness handles={handles} visibleRules={false} />);
    await fill(byTestId(view.host, "title") as HTMLInputElement, "x");
    await act(async () => (byTestId(view.host, "title") as HTMLInputElement).blur());
    let unmatched: unknown[] = [];
    await act(async () => {
      unmatched = handles.server?.setErrors([
        { field: "token", message: "令牌被吊销" },
        { field: "title", message: "名称已存在" },
      ]).unmatched ?? [];
      handles.failure?.show();
    });
    expect(unmatched).toEqual([]);
    expect(handles.form?.getFieldError("token")).toEqual(["令牌被吊销"]);
    expect(document.activeElement).toBe(byTestId(view.host, "title"));
    const texts = Array.from(view.host.querySelectorAll("[data-part='form-error-summary'] [data-part='item']"), (item) => item.textContent);
    expect(texts).toEqual(["访问令牌 令牌被吊销", "名称已存在"]);
  });

  it("服务端只报隐藏字段:show() 后汇总标题拿到焦点", async () => {
    const handles: Handles = { form: null, failure: null, server: null };
    view = await mount(<Harness handles={handles} visibleRules={false} />);
    await act(async () => {
      handles.server?.setErrors({ token: "令牌被吊销" });
      handles.failure?.show();
    });
    expect(document.activeElement).toBe(view.host.querySelector("[data-part='form-error-summary'] [data-part='title']"));
  });
});

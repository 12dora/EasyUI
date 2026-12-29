// @vitest-environment happy-dom
/**
 * 用户风险:提交后服务端说「编码已存在」,宿主手写 error 状态、逐字段拼 setFields,回填两次读到旧文案,
 * 字段不在表单里时报错被吞,改完字段红字还在。钉住 useServerErrors:两种形状都能回填、换文案即时生效
 * (含在 effect 里回填)、聚焦表单顺序第一个出错字段、不认识的字段原样返回、改动后自然消失、clear 只清自己写的。
 */
import { Form, type FormInstance } from "antd";
import { act, useEffect, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldInput } from "./field-adapter-input";
import { FormField } from "./form-field";
import { serverFieldPath, useServerErrors, type ServerErrorsController } from "./form-field-server-errors";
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
  server: ServerErrorsController | null;
}

function TestForm({ handles, children }: { handles: Handles; children: ReactNode }) {
  const [form] = Form.useForm();
  handles.form = form;
  handles.server = useServerErrors(form);
  return (
    <EasyAntdProviderZh layer={false}>
      <Form form={form}>{children}</Form>
    </EasyAntdProviderZh>
  );
}

function errorOf(host: HTMLElement, testId: string): string | null {
  return byTestId(host, testId).querySelector("[id$='-error']")?.textContent ?? null;
}

async function mountForm(): Promise<{ handles: Handles; host: HTMLElement }> {
  const handles: Handles = { form: null, server: null };
  view = await mount(
    <TestForm handles={handles}>
      <FormField name="code" label="编码" rules={[{ min: 2 }]} testId="code-field">
        <FieldInput testId="code" />
      </FormField>
      <Form.List name="items" initialValue={[{ qty: 1 }]}>
        {(fields) =>
          fields.map((field) => (
            <FormField key={field.key} name={[field.name, "qty"]} label="数量" testId={`qty-field-${field.name}`}>
              <FieldInput testId={`qty-${field.name}`} />
            </FormField>
          ))
        }
      </Form.List>
    </TestForm>,
  );
  return { handles, host: view.host };
}

describe("serverFieldPath", () => {
  it("点号 / 方括号路径拆成段,数字段转下标", () => {
    expect(serverFieldPath("items[0].qty")).toEqual(["items", 0, "qty"]);
    expect(serverFieldPath("items.0.qty")).toEqual(["items", 0, "qty"]);
    expect(serverFieldPath(["a", 1])).toEqual(["a", 1]);
  });
});

describe("useServerErrors", () => {
  it("对象形回填到字段(含 Form.List 行),聚焦第一个出错字段", async () => {
    const { handles, host } = await mountForm();
    await act(async () => {
      handles.server?.setErrors({ code: "编码已存在", "items[0].qty": "数量超出库存" });
    });
    expect(errorOf(host, "code-field")).toBe("编码已存在");
    expect(errorOf(host, "qty-field-0")).toBe("数量超出库存");
    expect(byTestId(host, "code").getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(byTestId(host, "code"));
  });

  it("再次回填换文案时显示新文案;不认识的字段原样返回", async () => {
    const { handles, host } = await mountForm();
    await act(async () => {
      handles.server?.setErrors([{ field: "code", message: "编码已存在" }]);
    });
    let unmatched: unknown[] = [];
    await act(async () => {
      unmatched = handles.server?.setErrors([
        { field: "code", message: "编码已停用" },
        { field: "owner", message: "负责人已离职" },
      ]).unmatched ?? [];
    });
    expect(errorOf(host, "code-field")).toBe("编码已停用");
    expect(unmatched).toEqual([{ field: "owner", message: "负责人已离职" }]);
  });

  it("FormField hidden 登记的字段没有行内位置:报错只写进字段(不在 unmatched 里重复),可见字段照常写入;取消 hidden 后行内显示", async () => {
    const handles: Handles = { form: null, server: null };
    const tree = (hidden: boolean) => (
      <TestForm handles={handles}>
        <FormField name="code" label="编码" testId="code-field">
          <FieldInput testId="code" />
        </FormField>
        {hidden ? (
          <FormField name="line" hidden initialValue="domestic" />
        ) : (
          <FormField name="line" label="线路" testId="line-field">
            <FieldInput testId="line" />
          </FormField>
        )}
      </TestForm>
    );
    view = await mount(tree(true));
    let unmatched: unknown[] = [];
    await act(async () => {
      unmatched = handles.server?.setErrors([
        { field: "line", message: "线路不可用" },
        { field: "code", message: "编码已存在" },
        { field: "ghost", message: "无此字段" },
      ]).unmatched ?? [];
    });
    expect(unmatched).toEqual([{ field: "ghost", message: "无此字段" }]);
    expect(errorOf(view.host, "code-field")).toBe("编码已存在");
    // 隐藏字段的报错写进字段(useFormErrorSummary 的汇总据此列出);unmatched = 没有登记字段的路径。
    expect(handles.form?.getFieldError("line")).toEqual(["线路不可用"]);
    await view.rerender(tree(false));
    await act(async () => {
      unmatched = handles.server?.setErrors({ line: "线路不可用" }).unmatched ?? [];
    });
    expect(unmatched).toEqual([]);
    expect(errorOf(view.host, "line-field")).toBe("线路不可用");
  });

  it("在 useEffect 里回填(如 useActionState 的结果):两次换文案显示新文案,不打 console", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const handles: Handles = { form: null, server: null };
    function Apply({ result }: { result: Record<string, string> | null }) {
      useEffect(() => {
        if (result) handles.server?.setErrors(result);
      }, [result]);
      return null;
    }
    const tree = (result: Record<string, string> | null) => (
      <TestForm handles={handles}>
        <FormField name="code" label="编码" testId="code-field">
          <FieldInput testId="code" />
        </FormField>
        <Apply result={result} />
      </TestForm>
    );
    view = await mount(tree({ code: "编码已存在" }));
    expect(errorOf(view.host, "code-field")).toBe("编码已存在");
    await view.rerender(tree({ code: "编码已停用" }));
    expect(errorOf(view.host, "code-field")).toBe("编码已停用");
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

});

describe("useServerErrors · 顺序与清除", () => {
  it("按表单顺序聚焦第一个出错字段,不按服务端顺序", async () => {
    const { handles, host } = await mountForm();
    await act(async () => {
      handles.server?.setErrors([
        { field: "items.0.qty", message: "数量超出库存" },
        { field: "code", message: "编码已存在" },
      ]);
    });
    expect(document.activeElement).toBe(byTestId(host, "code"));
  });

  it("无规则字段的服务端错误:改动后消失,再次提交也消失", async () => {
    const { handles, host } = await mountForm();
    await act(async () => {
      handles.server?.setErrors({ "items.0.qty": "数量超出库存" });
    });
    await fill(byTestId(host, "qty-0") as HTMLInputElement, "2");
    await settle();
    expect(errorOf(host, "qty-field-0")).toBeNull();

    await act(async () => {
      handles.server?.setErrors({ "items.0.qty": "数量超出库存" });
    });
    await act(async () => {
      await handles.form?.validateFields().catch(() => undefined);
    });
    expect(errorOf(host, "qty-field-0")).toBeNull();
  });

  it("Form.List 删行后 clear 仍认得移到前面的那行的服务端错误", async () => {
    const handles: Handles = { form: null, server: null };
    let removeRow: ((index: number) => void) | null = null;
    view = await mount(
      <TestForm handles={handles}>
        <Form.List name="items" initialValue={[{ qty: 1 }, { qty: 2 }]}>
          {(fields, { remove }) => {
            removeRow = remove;
            return fields.map((field) => (
              <FormField key={field.key} name={[field.name, "qty"]} label="数量" testId={`qty-field-${field.name}`}>
                <FieldInput testId={`qty-${field.name}`} />
              </FormField>
            ));
          }}
        </Form.List>
      </TestForm>,
    );
    await act(async () => {
      handles.server?.setErrors({ "items[1].qty": "数量超出库存" });
    });
    expect(errorOf(view.host, "qty-field-1")).toBe("数量超出库存");
    await act(async () => removeRow?.(0));
    expect(errorOf(view.host, "qty-field-0")).toBe("数量超出库存");
    await act(async () => handles.server?.clear());
    expect(errorOf(view.host, "qty-field-0")).toBeNull();
  });

  it("clear 清掉自己写的;用户改动后由规则接管,clear 不清规则错误", async () => {
    const { handles, host } = await mountForm();
    await act(async () => {
      handles.server?.setErrors({ code: "编码已存在", "items.0.qty": "数量超出库存" });
    });
    await fill(byTestId(host, "code") as HTMLInputElement, "x");
    await settle();
    expect(errorOf(host, "code-field")).toBe("编码至少 2 个字符");
    expect(errorOf(host, "qty-field-0")).toBe("数量超出库存");
    await act(async () => handles.server?.clear());
    expect(errorOf(host, "code-field")).toBe("编码至少 2 个字符");
    expect(errorOf(host, "qty-field-0")).toBeNull();
  });
});

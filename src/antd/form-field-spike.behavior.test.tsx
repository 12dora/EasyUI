// @vitest-environment happy-dom
/**
 * Spike(FormField 选型依据,钉住 antd 6 的实际行为,antd 升级后若变化这里会先红):
 *
 * 1. `noStyle` 的 Form.Item 下 `Form.Item.useStatus()` 能读到 errors,但 antd 的 StatusProvider 只按「状态档位」
 *    (error / validating / '')缓存上下文:错误文案从 A 换成 B 而档位不变时仍返回 A —— `setFields` 换文案、
 *    事件之外(定时器 / await / effect)的校验都会碰上。所以 FormField 不用 useStatus。
 * 2. FormField 的读法:直接渲染 antd 自带的 `@rc-component/form` `Field`(渲染函数收到本实体的 meta),
 *    字段上下文取自外层无名 Form.Item 的渲染函数并显式提供;meta 换文案时实体自己重渲染。
 * 3. Form.List 前缀:无名 Form.Item 渲染函数拿到的字段上下文在 Form.List 内带 `prefixName`(rc Field 靠它算绝对路径)。
 */
import { Field as RcField, FieldContext } from "@rc-component/form";
import { Form, type FormInstance } from "antd";
import { act, type ComponentProps, type ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function StatusProbe(props: { value?: string; onChange?: (value: string) => void }) {
  const { errors } = Form.Item.useStatus();
  return (
    <span data-test-id="probe" data-value={props.value ?? ""}>
      {errors.map(String).join("|")}
    </span>
  );
}

function InjectedProbe(props: { probeErrors?: unknown[] }) {
  return <span data-test-id="probe">{(props.probeErrors ?? []).map(String).join("|")}</span>;
}

function Host({ formRef, children }: { formRef: { current: FormInstance | null }; children: ReactNode }) {
  const [form] = Form.useForm();
  formRef.current = form;
  return <Form form={form}>{children}</Form>;
}

function probeText(): string {
  return view?.host.querySelector("[data-test-id='probe']")?.textContent ?? "";
}

async function afterTimer(run: () => unknown): Promise<void> {
  await act(async () => {
    await new Promise<void>((resolve) => {
      window.setTimeout(() => void Promise.resolve(run()).catch(() => undefined).finally(resolve), 0);
    });
    await new Promise((resolve) => window.setTimeout(resolve, 10));
  });
}

describe("spike:noStyle + Form.Item.useStatus", () => {
  it("能读到校验错误", async () => {
    const formRef: { current: FormInstance | null } = { current: null };
    view = await mount(
      <Host formRef={formRef}>
        <Form.Item name="title" noStyle rules={[{ required: true, message: "必填" }]}>
          <StatusProbe />
        </Form.Item>
      </Host>,
    );
    await act(async () => {
      await formRef.current?.validateFields().catch(() => undefined);
    });
    expect(probeText()).toBe("必填");
  });

  it("档位不变、文案改变时读到的是旧文案:setFields 换文案", async () => {
    const formRef: { current: FormInstance | null } = { current: null };
    view = await mount(
      <Host formRef={formRef}>
        <Form.Item name="title" noStyle>
          <StatusProbe />
        </Form.Item>
      </Host>,
    );
    await act(async () => formRef.current?.setFields([{ name: "title", errors: ["名称已存在"] }]));
    expect(probeText()).toBe("名称已存在");
    await act(async () => formRef.current?.setFields([{ name: "title", errors: ["名称过长"] }]));
    expect(formRef.current?.getFieldError("title")).toEqual(["名称过长"]);
    expect(probeText()).toBe("名称已存在");
  });

  it("档位不变、文案改变时读到的是旧文案:定时器里校验", async () => {
    const formRef: { current: FormInstance | null } = { current: null };
    view = await mount(
      <Host formRef={formRef}>
        <Form.Item name="title" noStyle rules={[{ required: true, message: "必填" }]}>
          <StatusProbe />
        </Form.Item>
      </Host>,
    );
    await act(async () => formRef.current?.setFields([{ name: "title", errors: ["名称已存在"] }]));
    await afterTimer(() => formRef.current?.validateFields());
    expect(formRef.current?.getFieldError("title")).toEqual(["必填"]);
    expect(probeText()).toBe("名称已存在");
  });
});

describe("spike:FormField 的读法", () => {
  it("显式提供外层上下文的 rc Field:渲染函数的 meta 每次都是最新的", async () => {
    const formRef: { current: FormInstance | null } = { current: null };
    view = await mount(
      <Host formRef={formRef}>
        <Form.Item noStyle shouldUpdate={() => false}>
          {(context) => (
            <FieldContext.Provider value={context as unknown as ComponentProps<typeof FieldContext.Provider>["value"]}>
              <RcField name="title" rules={[{ required: true, message: "必填" }]}>
                {(_control, meta) => <InjectedProbe probeErrors={meta.errors} />}
              </RcField>
            </FieldContext.Provider>
          )}
        </Form.Item>
      </Host>,
    );
    await act(async () => formRef.current?.setFields([{ name: "title", errors: ["名称已存在"] }]));
    await act(async () => formRef.current?.setFields([{ name: "title", errors: ["名称过长"] }]));
    expect(probeText()).toBe("名称过长");
    await afterTimer(() => formRef.current?.validateFields());
    expect(probeText()).toBe("必填");
  });

  it("Form.List 内无名 Form.Item 渲染函数的上下文带列表前缀 prefixName", async () => {
    const formRef: { current: FormInstance | null } = { current: null };
    const seen: unknown[] = [];
    view = await mount(
      <Host formRef={formRef}>
        <Form.Item noStyle shouldUpdate={() => false}>
          {(context) => {
            seen.push((context as { prefixName?: unknown }).prefixName);
            return null;
          }}
        </Form.Item>
        <Form.List name="items" initialValue={[{}]}>
          {(fields) =>
            fields.map((field) => (
              <Form.Item key={field.key} noStyle shouldUpdate={() => false}>
                {(context) => {
                  seen.push((context as { prefixName?: unknown }).prefixName);
                  return null;
                }}
              </Form.Item>
            ))
          }
        </Form.List>
      </Host>,
    );
    expect(seen[0]).toBeUndefined();
    expect(seen[seen.length - 1]).toEqual(["items"]);
  });
});

// FormField 行为测试共用夹具(不随包发布):真实 antd Form + 中/英 Provider,不 mock。
import { Form, type FormInstance } from "antd";
import { act, type ReactNode } from "react";

import { settle } from "../enterprise/behavior-test-utils";
import { EasyAntdProviderEn } from "./provider-en";
import { EasyAntdProviderZh } from "./provider-zh";

export type FormRef = { current: FormInstance | null };

export function TestForm({ formRef, children, en, name }: { formRef: FormRef; children: ReactNode; en?: boolean; name?: string }) {
  const [form] = Form.useForm();
  formRef.current = form;
  const Provider = en ? EasyAntdProviderEn : EasyAntdProviderZh;
  return (
    <Provider layer={false}>
      <Form form={form} name={name}>
        {children}
      </Form>
    </Provider>
  );
}

/** 在 act 里等定时器回调(非事件上下文)跑完。 */
export async function later(run: () => unknown): Promise<void> {
  await act(async () => {
    await new Promise<void>((resolve) => {
      window.setTimeout(() => {
        void Promise.resolve(run()).catch(() => undefined).finally(resolve);
      }, 0);
    });
  });
  await settle();
}

export async function validate(formRef: FormRef): Promise<void> {
  await act(async () => {
    await formRef.current?.validateFields().catch(() => undefined);
  });
}

export function errorNode(host: HTMLElement): HTMLElement | null {
  return host.querySelector("[id$='-error']");
}

/** StepsForm 行为测试共用的三步向导与读取工具(两份测试文件共用)。 */
import { act } from "react";

import { byTestId, click, fill, settle } from "../enterprise/behavior-test-utils";
import { FieldInput } from "./field-adapter-input";
import { FormField } from "./form-field";
import { EasyAntdProviderZh } from "./provider-zh";
import { StepsForm, type StepsFormHelpers, type StepsFormProps } from "./steps-form";

export interface Values {
  code?: string;
  contact?: string;
  note?: string;
}

export type StepFinish = (values: Values, helpers: StepsFormHelpers) => boolean | void | Promise<boolean | void>;

export type WizardProps = Partial<StepsFormProps<Values>> & { stepOneFinish?: StepFinish; stepTwoFinish?: StepFinish };

export function Wizard({ stepOneFinish, stepTwoFinish, ...props }: WizardProps) {
  return (
    <EasyAntdProviderZh layer={false}>
      <StepsForm<Values> testId="wizard" footerSticky={false} {...props}>
        <StepsForm.Step<Values> name="base" title="基本信息" onFinish={stepOneFinish}>
          <FormField name="code" label="编码" rules={[{ required: true }]} testId="code-field">
            <FieldInput testId="code" />
          </FormField>
        </StepsForm.Step>
        <StepsForm.Step<Values> name="contact" title="联系人" initialValues={{ contact: "张三" }} onFinish={stepTwoFinish}>
          <FormField name="contact" label="联系人" rules={[{ required: true }]} testId="contact-field">
            <FieldInput testId="contact" />
          </FormField>
        </StepsForm.Step>
        <StepsForm.Step name="confirm" title="确认">
          <FormField name="note" label="备注" testId="note-field">
            <FieldInput testId="note" />
          </FormField>
        </StepsForm.Step>
      </StepsForm>
    </EasyAntdProviderZh>
  );
}

export const current = (host: HTMLElement) => byTestId(host, "wizard").getAttribute("data-current");
export const stepState = (host: HTMLElement, key: string) => byTestId(host, `wizard-header-step-${key}`).getAttribute("data-state");
export const inputOf = (host: HTMLElement, testId: string) => byTestId(host, testId) as HTMLInputElement;
export const panelOf = (host: HTMLElement, key: string) => byTestId(host, `wizard-step-${key}`);

export async function next(host: HTMLElement, part: "next" | "submit" = "next"): Promise<void> {
  await click(byTestId(host, `wizard-${part}`));
  await settle(30);
}

export async function back(host: HTMLElement): Promise<void> {
  await click(byTestId(host, "wizard-prev"));
  await settle(30);
}

/** 回车隐式提交:直接在本步 `<form>` 上派发 submit。 */
export async function submitForm(host: HTMLElement, key: string): Promise<void> {
  const form = byTestId(host, `wizard-step-${key}-form`);
  await act(async () => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  await settle(30);
}

export async function toLastStep(host: HTMLElement): Promise<void> {
  await fill(inputOf(host, "code"), "R-01");
  await next(host);
  await next(host);
}

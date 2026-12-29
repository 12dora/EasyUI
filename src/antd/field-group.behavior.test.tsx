// @vitest-environment happy-dom
/**
 * 用户风险:金额 + 币种这类组合控件放进 FormField 后,几个控件写同一个 id、标签点不到第一个控件、
 * 值写不回 Form、Form 禁用时只禁了一半。渲染真实 antd Form + FormField(不 mock)。
 */
import { Form } from "antd";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, click, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldGroup } from "./field-group";
import { HALF_HEIGHT_CLASS } from "./field-half-height";
import { FieldInput } from "./field-adapter-input";
import { FieldSelect } from "./field-adapter-select";
import { FormField } from "./form-field";
import { EasyAntdProviderZh } from "./provider-zh";
import { TestForm, type FormRef } from "./form-field-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

interface Cost {
  amount: string;
  currency: string;
}

const CURRENCIES = [
  { value: "CNY", label: "人民币" },
  { value: "USD", label: "美元" },
];

/** 一个字段值(金额 + 币种)由两个控件共同编辑。 */
function CostControl({ value, onChange }: { value?: Cost; onChange?: (next: Cost) => void }) {
  const current = value ?? { amount: "", currency: "CNY" };
  return (
    <FieldGroup testId="cost">
      <FieldInput testId="cost-amount" value={current.amount} onChange={(event) => onChange?.({ ...current, amount: event.target.value })} />
      <FieldSelect testId="cost-currency" aria-label="币种" value={current.currency} options={CURRENCIES} onChange={(currency) => onChange?.({ ...current, currency })} />
    </FieldGroup>
  );
}

describe("FieldGroup", () => {
  it("在 FormField 里:一个标签指向第一个控件,其余成员不重复 id,成员边框相接", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef} name="quote">
        <FormField name="cost" label="运费">
          <CostControl />
        </FormField>
      </TestForm>,
    );
    const labels = view.host.querySelectorAll("label");
    expect(labels).toHaveLength(1);
    const amount = byTestId(view.host, "cost-amount");
    const labelFor = labels[0]?.getAttribute("for") ?? "";
    expect(labelFor).not.toBe("");
    expect(amount.id).toBe(labelFor);
    expect(view.host.querySelectorAll(`[id="${labelFor}"]`)).toHaveLength(1);
    const group = byTestId(view.host, "cost");
    expect(group.classList.contains("ant-space-compact")).toBe(true);
    expect(group.getAttribute("role")).toBe("group");
    expect(group.contains(amount)).toBe(true);
    expect(group.contains(byTestId(view.host, "cost-currency"))).toBe(true);
  });

  it("值写回 Form:改金额、改币种都进同一个字段值", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef} name="quote">
        <FormField name="cost" label="运费" initialValue={{ amount: "", currency: "CNY" }}>
          <CostControl />
        </FormField>
      </TestForm>,
    );
    await fill(byTestId(view.host, "cost-amount") as HTMLInputElement, "120");
    expect(formRef.current?.getFieldValue("cost")).toEqual({ amount: "120", currency: "CNY" });
    const select = byTestId(view.host, "cost-currency").closest(".ant-select");
    if (!select) throw new Error("no currency select");
    await act(async () => {
      select.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    });
    await settle();
    const usd = document.body.querySelector<HTMLElement>('.ant-select-item-option[title="美元"]');
    if (!usd) throw new Error("no USD option");
    await click(usd);
    await settle();
    expect(formRef.current?.getFieldValue("cost")).toEqual({ amount: "120", currency: "USD" });
    expect(select.textContent).toContain("美元");
  });

  it("组的 size 优先于 Field 的:第一个成员与其余成员同为 lg", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FormField name="cost" label="运费" size="sm">
          <FieldGroup testId="sized" size="lg">
            <FieldInput testId="sized-amount" />
            <FieldSelect testId="sized-currency" aria-label="币种" options={CURRENCIES} />
          </FieldGroup>
        </FormField>
      </EasyAntdProviderZh>,
    );
    expect(byTestId(view.host, "sized-amount").classList.contains("ant-input-lg")).toBe(true);
    expect(byTestId(view.host, "sized-currency").closest(".ant-select")?.classList.contains("ant-select-lg")).toBe(true);
  });

  it("Field 解析出半高 2xs:全部成员都是半高(不只第一个);成员自己写的 size 仍然优先", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FormField name="range" label="区间" size="2xs">
          <FieldGroup testId="half">
            <FieldInput testId="half-from" />
            <FieldInput testId="half-to" aria-label="至" />
            <FieldInput testId="half-own" aria-label="备注" size="md" />
          </FieldGroup>
        </FormField>
      </EasyAntdProviderZh>,
    );
    const half = (id: string) => byTestId(view!.host, id).closest(`.${HALF_HEIGHT_CLASS}`) !== null;
    expect(half("half-from")).toBe(true);
    expect(half("half-to")).toBe(true);
    expect(half("half-own")).toBe(false);
  });

  it("组名取 Field 标签;给 aria-label 时以它为准", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FormField name="cost" label="运费">
          <FieldGroup testId="named" aria-label="金额与币种">
            <FieldInput />
          </FieldGroup>
        </FormField>
      </EasyAntdProviderZh>,
    );
    const group = byTestId(view.host, "named");
    expect(group.getAttribute("aria-label")).toBe("金额与币种");
    expect(group.getAttribute("aria-labelledby")).toBeNull();
  });

  it("Form disabled:全部成员禁用", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <Form disabled name="locked">
          <FormField name="cost" label="运费" initialValue={{ amount: "5", currency: "USD" }}>
            <CostControl />
          </FormField>
        </Form>
      </EasyAntdProviderZh>,
    );
    expect((byTestId(view.host, "cost-amount") as HTMLInputElement).disabled).toBe(true);
    expect(byTestId(view.host, "cost-currency").closest(".ant-select")?.classList.contains("ant-select-disabled")).toBe(true);
  });
});

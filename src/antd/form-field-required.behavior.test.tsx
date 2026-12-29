// @vitest-environment happy-dom
/**
 * 用户风险:函数规则的必填随别的字段变(「类型选其他时说明必填」),提交报「必填」却没有星号 / aria-required;
 * 裸 antd 控件出错时没有红框(antd 具名 Form.Item 的状态不再传给它)。真实 antd Form,不 mock。
 */
import { Input } from "antd";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldInput } from "./field-adapter-input";
import { FieldCheckboxGroup } from "./field-adapters-check";
import { FieldChoiceList, FieldSegmented } from "./field-adapters-choice";
import { FormField } from "./form-field";
import { TestForm, validate, type FormRef } from "./form-field-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

describe("FormField 必填标记与裸控件错误态", () => {
  it("函数规则 + dependencies:依赖字段变化后星号与 aria-required 跟着变", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="type" label="类型">
          <FieldInput testId="type" />
        </FormField>
        <FormField
          name="note"
          label="说明"
          dependencies={["type"]}
          rules={[({ getFieldValue }) => ({ required: getFieldValue("type") === "other" })]}
          testId="note-field"
        >
          <FieldInput testId="note" />
        </FormField>
      </TestForm>,
    );
    expect(byTestId(view.host, "note-field").textContent).not.toContain("*");
    expect(byTestId(view.host, "note").hasAttribute("aria-required")).toBe(false);

    await fill(byTestId(view.host, "type") as HTMLInputElement, "other");
    await settle();
    expect(byTestId(view.host, "note-field").textContent).toContain("*");
    expect(byTestId(view.host, "note").getAttribute("aria-required")).toBe("true");

    await fill(byTestId(view.host, "type") as HTMLInputElement, "plain");
    await settle();
    expect(byTestId(view.host, "note").hasAttribute("aria-required")).toBe(false);
  });

  it("裸 antd Input 出错时补 status=error(红框),改对后去掉;自带 status 优先", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="code" label="编码" rules={[{ required: true }]}>
          <Input data-test-id="code" />
        </FormField>
        <FormField name="memo" label="备注" rules={[{ required: true }]}>
          <Input data-test-id="memo" status="warning" />
        </FormField>
      </TestForm>,
    );
    expect(view.host.querySelector(".ant-input-status-error")).toBeNull();
    await validate(formRef);
    expect(byTestId(view.host, "code").className).toContain("ant-input-status-error");
    expect(byTestId(view.host, "memo").className).toContain("ant-input-status-warning");

    await fill(byTestId(view.host, "code") as HTMLInputElement, "A1");
    await settle();
    expect(byTestId(view.host, "code").className).not.toContain("ant-input-status-error");
  });
});

describe("必填对读屏可见(星号对读屏隐藏)", () => {
  const OPTIONS = [
    { value: "mail", label: "邮件" },
    { value: "sms", label: "短信" },
  ];
  const required = [{ required: true }];

  it("写不了 aria-required 的组控件(勾选组 / 分段切换):标签里补读屏文字「必填」,组名经 aria-labelledby 读到它", async () => {
    view = await mount(
      <TestForm formRef={{ current: null }}>
        <FormField name="channels" label="通知渠道" rules={required}>
          <FieldCheckboxGroup options={OPTIONS} testId="channels" />
        </FormField>
        <FormField name="direction" label="方向" rules={required}>
          <FieldSegmented aria-label="方向" options={OPTIONS} testId="direction" />
        </FormField>
      </TestForm>,
    );
    await settle();
    for (const id of ["channels", "direction"]) {
      const group = byTestId(view.host, id);
      expect(group.hasAttribute("aria-required"), id).toBe(false);
      const label = document.getElementById(group.getAttribute("aria-labelledby") ?? "") as HTMLElement;
      const text = label.querySelector("[data-part='required-text']") as HTMLElement;
      expect(text.className, id).toContain("sr-only");
      expect(text.textContent?.trim(), id).toBe("必填");
    }
  });

  it("能写 aria-required 的控件不补文字:输入框、ChoiceList 的 radiogroup", async () => {
    view = await mount(
      <TestForm formRef={{ current: null }}>
        <FormField name="name" label="名称" rules={required} testId="name-field">
          <FieldInput testId="name" />
        </FormField>
        <FormField name="plan" label="方案" rules={required} testId="plan-field">
          <FieldChoiceList options={[{ value: "a", title: "甲" }, { value: "b", title: "乙" }]} testId="plan" />
        </FormField>
      </TestForm>,
    );
    await settle();
    expect(byTestId(view.host, "name").getAttribute("aria-required")).toBe("true");
    expect(byTestId(view.host, "plan").getAttribute("aria-required")).toBe("true");
    expect(view.host.querySelector("[data-part='required-text']")).toBeNull();
  });

  it("不必填时不补文字;文案随 locale(en: required)", async () => {
    view = await mount(
      <TestForm formRef={{ current: null }}>
        <FormField name="channels" label="Channels" rules={required} labels={{ required: "required" }}>
          <FieldCheckboxGroup options={OPTIONS} testId="channels" />
        </FormField>
        <FormField name="optional" label="可选">
          <FieldCheckboxGroup options={OPTIONS} testId="optional" />
        </FormField>
      </TestForm>,
    );
    await settle();
    const texts = Array.from(view.host.querySelectorAll("[data-part='required-text']")).map((node) => node.textContent?.trim());
    expect(texts).toEqual(["required"]);
  });
});

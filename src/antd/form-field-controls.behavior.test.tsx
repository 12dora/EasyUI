// @vitest-environment happy-dom
/**
 * FormField 接到各控件 / Form.List / 自定义 id / 联动校验:渲染真实 antd Form(不 mock)。
 */
import { Form, Input } from "antd";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, click, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldInput } from "./field-adapter-input";
import { FieldSelect } from "./field-adapter-select";
import { FieldSwitch } from "./field-adapters-choice";
import { FormField } from "./form-field";
import { errorNode, TestForm, validate, type FormRef } from "./form-field-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

describe("FormField controls", () => {
  it("FieldSelect 必填:错误态与错误文字", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="level" label="级别" rules={[{ required: true }]}>
          <FieldSelect options={[{ value: "a", label: "A" }]} testId="level" />
        </FormField>
      </TestForm>,
    );
    await validate(formRef);
    expect(errorNode(view.host)?.textContent).toBe("级别为必填项");
    expect(view.host.querySelector(".ant-select-status-error")).not.toBeNull();
  });

  it("FieldSwitch 取 Form 的值并回写(缺省 valuePropName 即可)", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="enabled" label="启用" initialValue={false}>
          <FieldSwitch testId="enabled" />
        </FormField>
      </TestForm>,
    );
    const toggle = byTestId(view.host, "enabled");
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    await click(toggle);
    expect(formRef.current?.getFieldValue("enabled")).toBe(true);
    expect(byTestId(view.host, "enabled").getAttribute("aria-checked")).toBe("true");
  });

  it("Form.List 内用相对名,错误落在本行", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef} name="demo">
        <Form.List name="items" initialValue={[{ qty: "1" }, { qty: "" }]}>
          {(fields) =>
            fields.map((field) => (
              <FormField key={field.key} name={[field.name, "qty"]} label="数量" rules={[{ required: true }]} testId={`row-${field.name}`}>
                <FieldInput testId={`qty-${field.name}`} />
              </FormField>
            ))
          }
        </Form.List>
      </TestForm>,
    );
    await validate(formRef);
    expect(byTestId(view.host, "row-0").querySelector("[id$='-error']")).toBeNull();
    expect(byTestId(view.host, "row-1").querySelector("[id$='-error']")?.textContent).toBe("数量为必填项");
    expect(byTestId(view.host, "qty-1").id).toBe("demo_items_1_qty");
  });

  it("控件自带 id 时标签指向它;裸 antd 控件也拿到字段 id", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef} name="demo">
        <FormField name="title" label="名称" testId="title-field">
          <FieldInput id="custom-title" testId="title" />
        </FormField>
        <FormField name="raw" label="原始" testId="raw-field">
          <Input data-test-id="raw" />
        </FormField>
      </TestForm>,
    );
    expect(byTestId(view.host, "title").id).toBe("custom-title");
    expect(byTestId(view.host, "title-field").querySelector("label")?.getAttribute("for")).toBe("custom-title");
    expect(byTestId(view.host, "raw").id).toBe("demo_raw");
    expect(byTestId(view.host, "raw-field").querySelector("label")?.getAttribute("for")).toBe("demo_raw");
  });

  it("scrollToField / focusField 能找到并聚焦控件(ref 透传)", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="title" label="名称">
          <FieldInput testId="title" />
        </FormField>
      </TestForm>,
    );
    await act(async () => formRef.current?.focusField("title"));
    expect(document.activeElement).toBe(byTestId(view.host, "title"));
  });
});

describe("FormField dependencies", () => {
  it("dependencies:依赖字段变化时重新校验本字段", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="password" label="密码">
          <FieldInput testId="password" />
        </FormField>
        <FormField
          name="confirm"
          label="确认密码"
          dependencies={["password"]}
          rules={[
            ({ getFieldValue }) => ({
              validator: (_, value) => (value === getFieldValue("password") ? Promise.resolve() : Promise.reject(new Error("两次输入不一致"))),
            }),
          ]}
        >
          <FieldInput testId="confirm" />
        </FormField>
      </TestForm>,
    );
    await fill(byTestId(view.host, "password") as HTMLInputElement, "abc");
    await fill(byTestId(view.host, "confirm") as HTMLInputElement, "abc");
    await settle();
    expect(errorNode(view.host)).toBeNull();
    await fill(byTestId(view.host, "password") as HTMLInputElement, "abcd");
    await settle();
    expect(errorNode(view.host)?.textContent).toBe("两次输入不一致");
    expect(byTestId(view.host, "confirm").getAttribute("aria-invalid")).toBe("true");
  });
});

describe("FormField messageLabel", () => {
  it("标签不是文字时校验文案用 messageLabel,都没有时用「此项」", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <Form.List name="items" initialValue={[{}]}>
          {(fields) =>
            fields.map((field) => (
              <div key={field.key}>
                <FormField name={[field.name, "qty"]} label={<b>数量</b>} messageLabel="数量" rules={[{ required: true }]} testId="qty-field">
                  <FieldInput />
                </FormField>
                <FormField name={[field.name, "price"]} label={<b>单价</b>} rules={[{ required: true }]} testId="price-field">
                  <FieldInput />
                </FormField>
              </div>
            ))
          }
        </Form.List>
      </TestForm>,
    );
    await validate(formRef);
    expect(byTestId(view.host, "qty-field").querySelector("[id$='-error']")?.textContent).toBe("数量为必填项");
    expect(byTestId(view.host, "price-field").querySelector("[id$='-error']")?.textContent).toBe("此项为必填项");
  });
});

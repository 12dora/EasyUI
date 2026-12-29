// @vitest-environment happy-dom
/**
 * 用户风险:antd Form 校验的字段只能用 antd 的标签 / 错误外观,库 `Field` 读不到 Form.Item 的校验状态,
 * 宿主只好手写 `error={...}` 或保留 `Form.Item tooltip`。这里渲染真实 antd Form(不 mock),
 * 钉住 FormField 接线:标签 / 必填 / help / 错误文字 / aria 归库的 Field。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldInput } from "./field-adapter-input";
import { FormField } from "./form-field";
import { errorNode, TestForm, validate, type FormRef } from "./form-field-test-support";
import { FORM_FIELD_LABEL_CATALOG, FORM_VALIDATE_MESSAGES_CATALOG } from "./form-validate-messages-labels";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

describe("FormField", () => {
  it("label 指向 antd 字段 id,必填由 rules 推出,校验错误用库的错误文字并挂到 aria-describedby", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef} name="demo">
        <FormField name="title" label="名称" rules={[{ required: true }]} testId="title-field">
          <FieldInput testId="title" />
        </FormField>
      </TestForm>,
    );
    const input = byTestId(view.host, "title") as HTMLInputElement;
    expect(input.id).toBe("demo_title");
    expect(view.host.querySelector("label")?.getAttribute("for")).toBe("demo_title");
    expect(input.getAttribute("aria-required")).toBe("true");
    expect(byTestId(view.host, "title-field").textContent).toContain("*");
    expect(errorNode(view.host)).toBeNull();

    await validate(formRef);
    const error = errorNode(view.host);
    expect(error?.textContent).toBe("名称为必填项");
    expect(input.getAttribute("aria-describedby")).toBe(error?.id);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(view.host.querySelector(".ant-input-status-error")).not.toBeNull();
    // noStyle:不渲染 antd 的表单项外观 / 错误列表。
    expect(view.host.querySelector(".ant-form-item")).toBeNull();
    expect(view.host.querySelector(".ant-form-item-explain")).toBeNull();
  });

  it("输入后按规则重新校验,文案跟着规则变;值写进 Form,控件自己的 onChange 照常调用", async () => {
    const formRef: FormRef = { current: null };
    const onChange = vi.fn();
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="code" label="编码" rules={[{ required: true }, { min: 3 }]}>
          <FieldInput testId="code" onChange={onChange} />
        </FormField>
      </TestForm>,
    );
    const input = byTestId(view.host, "code") as HTMLInputElement;
    await fill(input, "a");
    await settle();
    expect(errorNode(view.host)?.textContent).toBe("编码至少 3 个字符");
    expect(formRef.current?.getFieldValue("code")).toBe("a");
    expect(onChange).toHaveBeenCalledTimes(1);

    await fill(input, "abc");
    await settle();
    expect(errorNode(view.host)).toBeNull();
    expect(input.hasAttribute("aria-invalid")).toBe(false);
  });

  it("英文环境用英文校验文案", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef} en>
        <FormField name="title" label="Name" rules={[{ required: true }]}>
          <FieldInput />
        </FormField>
      </TestForm>,
    );
    await validate(formRef);
    expect(errorNode(view.host)?.textContent).toBe("Name is required");
  });

  it("显式 required 优先于 rules;规则自带 message 时用规则的", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="note" label="备注" required={false} rules={[{ required: true, message: "备注不能为空" }]} testId="note-field">
          <FieldInput testId="note" />
        </FormField>
      </TestForm>,
    );
    expect(byTestId(view.host, "note-field").textContent).not.toContain("*");
    expect(byTestId(view.host, "note").hasAttribute("aria-required")).toBe(false);
    await validate(formRef);
    expect(errorNode(view.host)?.textContent).toBe("备注不能为空");
  });

  it("help 渲染库的 ? 说明入口(替代 Form.Item tooltip)", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="rate" label="税率" help="按开票方所在地取值" testId="rate-field">
          <FieldInput testId="rate" />
        </FormField>
      </TestForm>,
    );
    const helpButton = byTestId(view.host, "rate-field-help");
    expect(helpButton.tagName).toBe("BUTTON");
    const input = byTestId(view.host, "rate");
    expect(input.getAttribute("aria-describedby")).toContain(`${input.id}-help`);
  });
});

describe("FormField description", () => {
  it("说明句经 FormField 透传:校验出错时错误在前、说明仍在,两者都进 aria-describedby", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="amount" label="发票金额" description="按整张发票填写；填 0 清除" rules={[{ required: true }]}>
          <FieldInput testId="amount" />
        </FormField>
      </TestForm>,
    );
    const input = byTestId(view.host, "amount");
    expect(view.host.querySelector("[data-part='field-description']")?.textContent).toBe("按整张发票填写；填 0 清除");
    await validate(formRef);
    const description = view.host.querySelector("[data-part='field-description']") as HTMLElement;
    expect(errorNode(view.host)).not.toBeNull();
    expect(input.getAttribute("aria-describedby")?.split(" ")).toEqual([errorNode(view.host)?.id, description.id]);
  });
});

describe("FORM_VALIDATE_MESSAGES_CATALOG", () => {
  function shape(value: unknown): unknown {
    if (typeof value !== "object" || value === null) return typeof value;
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, shape(inner)]));
  }

  it("中英文键一致", () => {
    expect(shape(FORM_VALIDATE_MESSAGES_CATALOG.en)).toEqual(shape(FORM_VALIDATE_MESSAGES_CATALOG["zh-CN"]));
    expect(shape(FORM_FIELD_LABEL_CATALOG.en)).toEqual(shape(FORM_FIELD_LABEL_CATALOG["zh-CN"]));
  });
});

// @vitest-environment happy-dom
/**
 * FormField 错误文案换档 / 异步校验 / 服务端写入:渲染真实 antd Form(不 mock)。
 */
import { act, useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldInput } from "./field-adapter-input";
import { FormField } from "./form-field";
import { errorNode, later, TestForm, validate, type FormRef } from "./form-field-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

describe("FormField error text", () => {
  it("同为错误、换文案时显示新文案:输入中 必填 → 最短长度", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="code" label="编码" rules={[{ required: true }, { min: 3 }]}>
          <FieldInput testId="code" />
        </FormField>
      </TestForm>,
    );
    const input = byTestId(view.host, "code") as HTMLInputElement;
    await fill(input, "a");
    await fill(input, "");
    await settle();
    expect(errorNode(view.host)?.textContent).toBe("编码为必填项");
    await fill(input, "ab");
    await settle();
    expect(errorNode(view.host)?.textContent).toBe("编码至少 3 个字符");
  });

  it("事件之外(定时器 / await 之后)校验或 setFields 换文案,显示新文案", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="qty" label="数量" rules={[{ required: true, message: "请输入数量" }]}>
          <FieldInput testId="qty" />
        </FormField>
      </TestForm>,
    );
    await later(() => formRef.current?.setFields([{ name: "qty", errors: ["数量超出库存"] }]));
    expect(errorNode(view.host)?.textContent).toBe("数量超出库存");
    await later(() => formRef.current?.validateFields());
    expect(errorNode(view.host)?.textContent).toBe("请输入数量");
    await later(() => formRef.current?.setFields([{ name: "qty", errors: ["数量已锁定"] }]));
    expect(errorNode(view.host)?.textContent).toBe("数量已锁定");
    expect(byTestId(view.host, "qty").getAttribute("aria-invalid")).toBe("true");
  });

  it("effect 里校验:换文案同样生效", async () => {
    const formRef: FormRef = { current: null };
    function ValidateOn({ mode }: { mode: string }) {
      useEffect(() => {
        formRef.current?.setFields([{ name: "title", errors: [`${mode} 下不可用`] }]);
      }, [mode]);
      return null;
    }
    const tree = (mode: string) => (
      <TestForm formRef={formRef}>
        <FormField name="title" label="名称">
          <FieldInput />
        </FormField>
        <ValidateOn mode={mode} />
      </TestForm>
    );
    view = await mount(tree("草稿"));
    expect(errorNode(view.host)?.textContent).toBe("草稿 下不可用");
    await view.rerender(tree("归档"));
    expect(errorNode(view.host)?.textContent).toBe("归档 下不可用");
  });
});

describe("FormField error lifetime", () => {
  it("写入的错误在改动或再次校验时清掉,无规则的字段也是", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="remark" label="备注">
          <FieldInput testId="remark" />
        </FormField>
      </TestForm>,
    );
    await act(async () => formRef.current?.setFields([{ name: "remark", errors: ["包含敏感词"] }]));
    expect(errorNode(view.host)?.textContent).toBe("包含敏感词");
    await fill(byTestId(view.host, "remark") as HTMLInputElement, "已改");
    await settle();
    expect(errorNode(view.host)).toBeNull();
    expect(byTestId(view.host, "remark").hasAttribute("aria-invalid")).toBe(false);

    await act(async () => formRef.current?.setFields([{ name: "remark", errors: ["包含敏感词"] }]));
    await validate(formRef);
    expect(errorNode(view.host)).toBeNull();
  });

  it("异步规则校验中保留上一次的错误,结果出来再换", async () => {
    const formRef: FormRef = { current: null };
    let finish: (() => void) | null = null;
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField
          name="code"
          label="编码"
          rules={[{ validator: () => new Promise<void>((_, reject) => { finish = () => reject(new Error("编码已存在")); }) }]}
        >
          <FieldInput testId="code" />
        </FormField>
      </TestForm>,
    );
    await act(async () => formRef.current?.setFields([{ name: "code", errors: ["编码已停用"] }]));
    await fill(byTestId(view.host, "code") as HTMLInputElement, "x");
    await settle();
    expect(formRef.current?.isFieldValidating("code")).toBe(true);
    expect(errorNode(view.host)?.textContent).toBe("编码已停用");
    await act(async () => finish?.());
    await settle();
    expect(errorNode(view.host)?.textContent).toBe("编码已存在");
  });
});

describe("FormField warning and unnamed forms", () => {
  it("warningOnly 规则的文案进警告通道(占提示位、警示色),不算错误", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="rate" label="税率" hint="单位:%" rules={[{ warningOnly: true, validator: () => Promise.reject(new Error("高于常用税率")) }]} testId="rate-field">
          <FieldInput testId="rate" />
        </FormField>
      </TestForm>,
    );
    expect(byTestId(view.host, "rate-field").textContent).toContain("单位:%");
    await validate(formRef);
    expect(byTestId(view.host, "rate-field").textContent).toContain("高于常用税率");
    expect(byTestId(view.host, "rate-field").textContent).not.toContain("单位:%");
    const warning = byTestId(view.host, "rate-field").querySelector<HTMLElement>("[data-part='field-warning']");
    expect(warning?.textContent).toBe("高于常用税率");
    expect(warning?.className).toContain("text-[rgb(var(--status-pending-ink))]");
    expect(byTestId(view.host, "rate").getAttribute("aria-describedby")?.split(" ")).toContain(warning?.id ?? "");
    expect(errorNode(view.host)).toBeNull();
    expect(byTestId(view.host, "rate").hasAttribute("aria-invalid")).toBe(false);
  });

  it("两张没有 name 的表单同名字段:id 不重复,标签与错误各连各的", async () => {
    const first: FormRef = { current: null };
    const second: FormRef = { current: null };
    view = await mount(
      <>
        <TestForm formRef={first}>
          <FormField name="status" label="状态" testId="first-field">
            <FieldInput testId="first" />
          </FormField>
        </TestForm>
        <TestForm formRef={second}>
          <FormField name="status" label="状态" rules={[{ required: true }]} testId="second-field">
            <FieldInput testId="second" />
          </FormField>
        </TestForm>
      </>,
    );
    const a = byTestId(view.host, "first");
    const b = byTestId(view.host, "second");
    expect(a.id).not.toBe(b.id);
    expect(byTestId(view.host, "second-field").querySelector("label")?.getAttribute("for")).toBe(b.id);
    await validate(second);
    expect(b.getAttribute("aria-describedby")).toBe(`${b.id}-error`);
    expect(document.getElementById(`${b.id}-error`)?.textContent).toBe("状态为必填项");
    expect(a.hasAttribute("aria-describedby")).toBe(false);
  });
});

// @vitest-environment happy-dom
/**
 * 勾选类 / 文件字段接进 FormField:取值(FieldCheckbox 自动 checked)、禁用跟随 Form、错误态与 aria 连线、
 * 多选组的 group 语义、文件选择的 accept / maxBytes 校验。真实 antd Form,不 mock。
 */
import { act, forwardRef, memo } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldCheckbox, FieldCheckboxGroup } from "./field-adapters-check";
import { DisabledForm } from "./field-adapters-check.test-support";
import { FormField } from "./form-field";
import { withFormFieldValueProp } from "./form-field-traits";
import { errorNode, TestForm, validate, type FormRef } from "./form-field-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

const OPTIONS = [
  { value: "mail", label: "邮件" },
  { value: "sms", label: "短信" },
  { value: "push", label: "推送", disabled: true },
];

const mustBeTrue = { validator: (_: unknown, value?: boolean) => (value ? Promise.resolve() : Promise.reject(new Error("请先同意"))) };

function box(testId: string): HTMLInputElement {
  return byTestId(view?.host ?? document.body, testId) as HTMLInputElement;
}

describe("FieldCheckbox", () => {
  it("memo / forwardRef 包装后仍按 checked 取值;宿主自写包装用 withFormFieldValueProp 声明", async () => {
    const Memoized = memo(FieldCheckbox);
    const Forwarded = forwardRef<HTMLInputElement, { label: string; testId: string }>(function Forwarded(props, _ref) {
      return <FieldCheckbox {...props} />;
    });
    const Declared = withFormFieldValueProp(Forwarded, "checked");
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="memo" initialValue>
          <Memoized label="甲" testId="memo" />
        </FormField>
        <FormField name="declared" initialValue>
          <Declared label="乙" testId="declared" />
        </FormField>
      </TestForm>,
    );
    expect(box("memo").checked).toBe(true);
    expect(box("declared").checked).toBe(true);
    await click(box("memo"));
    expect(formRef.current?.getFieldValue("memo")).toBe(false);
  });

  it("FormField 自动按 checked 取值并回写(不写 valuePropName)", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="agree" initialValue>
          <FieldCheckbox label="同意" testId="agree" />
        </FormField>
      </TestForm>,
    );
    expect(box("agree").checked).toBe(true);
    await click(box("agree"));
    expect(formRef.current?.getFieldValue("agree")).toBe(false);
    expect(box("agree").checked).toBe(false);
    await click(box("agree"));
    expect(formRef.current?.getFieldValue("agree")).toBe(true);
  });

  it("尚未取值时为未勾选;跟随 Form 禁用,自身 disabled={false} 优先", async () => {
    view = await mount(
      <DisabledForm>
        <FormField name="a">
          <FieldCheckbox label="甲" testId="a" />
        </FormField>
        <FormField name="b">
          <FieldCheckbox label="乙" disabled={false} testId="b" />
        </FormField>
      </DisabledForm>,
    );
    expect(box("a").checked).toBe(false);
    expect(box("a").disabled).toBe(true);
    expect(box("b").disabled).toBe(false);
  });

  it("校验失败:aria-invalid + 描红 + describedby 指向错误文字;必填规则写 aria-required", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="agree" rules={[{ required: true }, mustBeTrue]}>
          <FieldCheckbox label="同意" testId="agree" />
        </FormField>
      </TestForm>,
    );
    const input = box("agree");
    expect(input.getAttribute("aria-required")).toBe("true");
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    await validate(formRef);
    expect(errorNode(view.host)?.textContent).toBeTruthy();
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.className).toContain("outline-[rgb(var(--signal))]");
    const errorId = errorNode(view.host)?.id ?? "";
    expect(input.getAttribute("aria-describedby")?.split(" ")).toContain(errorId);
  });
});

describe("FieldCheckboxGroup ids", () => {
  it("没有 testId 时每个选项输入框也有稳定 id:`${组 id}-${值}`,且没有 data-test-id", async () => {
    view = await mount(
      <TestForm formRef={{ current: null }} name="ids">
        <FormField name="channels" label="渠道">
          <FieldCheckboxGroup options={OPTIONS} />
        </FormField>
      </TestForm>,
    );
    const group = view.host.querySelector<HTMLElement>("[role='group']") as HTMLElement;
    expect(group.id).not.toBe("");
    const inputs = Array.from(view.host.querySelectorAll<HTMLInputElement>("input[type='checkbox']"));
    expect(inputs.map((input) => input.id)).toEqual(OPTIONS.map((option) => `${group.id}-${option.value}`));
    expect(new Set(inputs.map((input) => input.id)).size).toBe(OPTIONS.length);
    expect(group.hasAttribute("data-test-id")).toBe(false);
    expect(inputs.every((input) => !input.hasAttribute("data-test-id"))).toBe(true);
  });

  it("选项值里的空格 / 点 / 冒号等字符不进 id(同 useControlId 的清理)", async () => {
    view = await mount(
      <TestForm formRef={{ current: null }} name="ids3">
        <FormField name="channels" label="渠道">
          <FieldCheckboxGroup
            options={[
              { value: "a b", label: "甲" },
              { value: "c.d:e#f", label: "乙" },
            ]}
          />
        </FormField>
      </TestForm>,
    );
    const group = view.host.querySelector<HTMLElement>("[role='group']") as HTMLElement;
    const ids = Array.from(view.host.querySelectorAll<HTMLInputElement>("input[type='checkbox']")).map((input) => input.id);
    expect(ids).toEqual([`${group.id}-ab`, `${group.id}-cdef`]);
    expect(ids.every((id) => /^[\w-]+$/.test(id))).toBe(true);
  });

  it("设了 testId 时 data-test-id 为 `${testId}-${值}`,id 不变", async () => {
    view = await mount(
      <TestForm formRef={{ current: null }} name="ids2">
        <FormField name="channels" label="渠道">
          <FieldCheckboxGroup options={OPTIONS} testId="channels" />
        </FormField>
      </TestForm>,
    );
    const group = byTestId(view.host, "channels");
    expect(box("channels-mail").id).toBe(`${group.id}-mail`);
  });
});

describe("FieldCheckboxGroup", () => {
  it("role=group,名字取 Field 标签(aria-labelledby),按选项顺序回写", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="channels" label="通知渠道" initialValue={["sms"]}>
          <FieldCheckboxGroup options={OPTIONS} testId="channels" />
        </FormField>
      </TestForm>,
    );
    const group = view.host.querySelector("[role='group']");
    if (!(group instanceof HTMLElement)) throw new Error("缺少 group");
    const label = document.getElementById(group.getAttribute("aria-labelledby") ?? "");
    expect(label?.textContent).toContain("通知渠道");
    expect(group.hasAttribute("aria-label")).toBe(false);
    // 组根是 div,不是可关联的控件:标签是纯文字,没有 for。
    expect(label?.tagName).toBe("SPAN");
    expect(view.host.querySelector("label[for]")).toBeNull();
    expect(box("channels-sms").checked).toBe(true);
    await click(box("channels-mail"));
    expect(formRef.current?.getFieldValue("channels")).toEqual(["mail", "sms"]);
    await click(box("channels-sms"));
    expect(formRef.current?.getFieldValue("channels")).toEqual(["mail"]);
  });

  it("选项 disabled 单独生效;Form 禁用整组;无 Field 标签时用 aria-label 或文案兜底", async () => {
    view = await mount(
      <TestForm formRef={{ current: null }}>
        <FieldCheckboxGroup options={OPTIONS} testId="plain" />
        <FieldCheckboxGroup options={OPTIONS} aria-label="渠道" testId="named" />
      </TestForm>,
    );
    expect(box("plain-push").disabled).toBe(true);
    expect(box("plain-mail").disabled).toBe(false);
    expect(byTestId(view.host, "plain").getAttribute("aria-label")).toBe("选项");
    expect(byTestId(view.host, "named").getAttribute("aria-label")).toBe("渠道");
    await view.unmount();
    view = await mount(
      <DisabledForm>
        <FormField name="c" label="渠道">
          <FieldCheckboxGroup options={OPTIONS} testId="all" />
        </FormField>
      </DisabledForm>,
    );
    expect(box("all-mail").disabled).toBe(true);
    expect(byTestId(view.host, "all").getAttribute("aria-disabled")).toBe("true");
  });

  it("必填校验失败:组上 aria-invalid + describedby 含错误 id,勾选框描红;不写 aria-required", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="channels" label="通知渠道" rules={[{ required: true, type: "array", min: 1, message: "至少选一项" }]}>
          <FieldCheckboxGroup options={OPTIONS} testId="channels" />
        </FormField>
      </TestForm>,
    );
    const group = byTestId(view.host, "channels");
    expect(group.hasAttribute("aria-required")).toBe(false);
    await validate(formRef);
    expect(errorNode(view.host)?.textContent).toBe("至少选一项");
    expect(group.getAttribute("aria-invalid")).toBe("true");
    expect(group.getAttribute("aria-describedby")?.split(" ")).toContain(errorNode(view.host)?.id ?? "");
    expect(box("channels-mail").className).toContain("outline-[rgb(var(--signal))]");
    await click(box("channels-mail"));
    expect(errorNode(view.host)).toBeNull();
  });

  it("焦点句柄:focusField 聚焦第一个已勾选项", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef} name="focus">
        <FormField name="channels" label="渠道" initialValue={["sms"]}>
          <FieldCheckboxGroup options={OPTIONS} testId="channels" />
        </FormField>
      </TestForm>,
    );
    await act(async () => formRef.current?.focusField("channels"));
    expect(document.activeElement).toBe(box("channels-sms"));
  });
});

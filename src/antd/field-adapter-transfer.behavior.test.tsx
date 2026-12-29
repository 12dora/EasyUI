// @vitest-environment happy-dom
/**
 * 用户风险:穿梭框搜不到拼音 / 首字母、命中不标出、标题不随语言、Form.Item 取不到 / 写不回已选 key。渲染真实 antd(不 mock)。
 */
import { Form, type FormInstance } from "antd";
import { act, createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Field } from "../primitives/field";
import { FieldTransfer, type FieldTransferOption } from "./field-adapter-transfer";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
beforeEach(() => installReducedMotion());
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

const PEOPLE: FieldTransferOption[] = [
  { key: "u1", name: "王小明", namePinyin: "wangxiaoming", namePinyinInitials: "wxm" },
  { key: "u2", name: "张三", namePinyin: "zhangsan", namePinyinInitials: "zs" },
];

async function type(input: HTMLInputElement, text: string) {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("FieldTransfer", () => {
  it("根与两栏带 testId,标题来自文案", async () => {
    view = await mount(<FieldTransfer testId="tf" options={PEOPLE} value={["u2"]} />);
    expect(byTestId(view.host, "tf-source").textContent).toContain("待选");
    expect(byTestId(view.host, "tf-target").textContent).toContain("张三");
    expect(byTestId(view.host, "tf").getAttribute("role")).toBe("group");
  });

  it("重渲染时两栏 testId 已一致,不重写;testId 变了才更新", async () => {
    view = await mount(<FieldTransfer testId="tf" options={PEOPLE} value={["u2"]} />);
    const setAttribute = vi.spyOn(Element.prototype, "setAttribute");
    await view.rerender(<FieldTransfer testId="tf" options={PEOPLE} value={["u1", "u2"]} />);
    expect(setAttribute.mock.calls.filter(([name]) => name === "data-test-id")).toHaveLength(0);
    setAttribute.mockRestore();
    await view.rerender(<FieldTransfer testId="tg" options={PEOPLE} value={["u1", "u2"]} />);
    expect(byTestId(view.host, "tg-source").textContent).toContain("待选");
  });

  it("英文标题", async () => {
    view = await mount(<FieldTransfer testId="tf" locale="en" options={PEOPLE} />);
    expect(byTestId(view.host, "tf-target").textContent).toContain("Selected");
  });

  it("首字母搜索过滤并标出命中", async () => {
    view = await mount(<FieldTransfer testId="tf" options={PEOPLE} />);
    const input = byTestId(view.host, "tf-source").querySelector("input[type='text'], input:not([type])") as HTMLInputElement;
    await type(input, "wxm");
    const source = byTestId(view.host, "tf-source");
    expect(source.textContent).toContain("王小明");
    expect(source.textContent).not.toContain("张三");
    expect(source.querySelector("mark[data-part='hit']")).not.toBeNull();
  });

  it("Form.Item 取值,移到右侧回写 key 数组", async () => {
    const form = createRef<FormInstance<{ members?: string[] }>>();
    view = await mount(
      <Form ref={form} initialValues={{ members: ["u2"] }}>
        <Form.Item name="members" label="成员">
          <FieldTransfer testId="tf" options={PEOPLE} />
        </Form.Item>
      </Form>,
    );
    expect(byTestId(view.host, "tf-target").textContent).toContain("张三");
    const checkbox = byTestId(view.host, "tf-source").querySelector(".ant-transfer-list-content-item, li") as HTMLElement;
    await click(checkbox);
    const toRight = view.host.querySelectorAll<HTMLButtonElement>(".ant-transfer-actions button, .ant-transfer-operation button")[0];
    await click(toRight);
    expect(form.current?.getFieldValue("members")).toEqual(expect.arrayContaining(["u1", "u2"]));
  });

  it("在 Field 里取 aria-invalid / describedby", async () => {
    view = await mount(
      <Field label="成员" error="必选">
        <FieldTransfer testId="tf" options={PEOPLE} />
      </Field>,
    );
    const root = byTestId(view.host, "tf");
    expect(root.getAttribute("aria-invalid")).toBe("true");
    expect(root.getAttribute("aria-describedby")).toContain("-error");
  });

  it("在 Field 里:组名取 Field 标签(aria-labelledby),不被 aria-label 盖掉", async () => {
    view = await mount(
      <Field label="成员">
        <FieldTransfer testId="tf" options={PEOPLE} aria-label="备用名" />
      </Field>,
    );
    const root = byTestId(view.host, "tf");
    const labelId = root.getAttribute("aria-labelledby") ?? "";
    expect(labelId).not.toBe("");
    expect(document.getElementById(labelId)?.textContent).toContain("成员");
    expect(root.hasAttribute("aria-label")).toBe(false);
  });

  it("不在 Field 里:aria-label 照常", async () => {
    view = await mount(<FieldTransfer testId="tf" options={PEOPLE} aria-label="成员" />);
    const root = byTestId(view.host, "tf");
    expect(root.getAttribute("aria-label")).toBe("成员");
    expect(root.hasAttribute("aria-labelledby")).toBe(false);
  });

  it("Form disabled 时显式 disabled={false} 仍禁用", async () => {
    view = await mount(
      <Form disabled>
        <FieldTransfer testId="tf" options={PEOPLE} disabled={false} />
      </Form>,
    );
    expect(view.host.querySelector(".ant-transfer-disabled")).not.toBeNull();
  });
});

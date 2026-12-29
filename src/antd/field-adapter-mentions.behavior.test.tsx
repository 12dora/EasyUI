// @vitest-environment happy-dom
/**
 * 用户风险:提及输入在 FormField 里取不到 / 写不回文本、标签点不到文本框、校验失败没有错误态、禁用被 Form 覆盖。
 * 渲染真实 antd Mentions(不 mock)。
 */
import { Form } from "antd";
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Dialog } from "../primitives/dialog";
import { FieldMentions } from "./field-adapter-mentions";
import { FormField } from "./form-field";
import { TestForm, validate, type FormRef } from "./form-field-test-support";
import { EasyAntdProviderZh } from "./provider-zh";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

const PEOPLE = [
  { value: "alice", label: "Alice" },
  { value: "bob", label: "Bob" },
];

describe("FieldMentions", () => {
  it("在 FormField 里:取初始值,输入写回 Form,标签指向文本框,testId 落在文本框上", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef} name="note">
        <FormField name="body" label="备注" initialValue="你好">
          <FieldMentions options={PEOPLE} testId="body" />
        </FormField>
      </TestForm>,
    );
    const textarea = byTestId(view.host, "body") as HTMLTextAreaElement;
    expect(textarea.tagName).toBe("TEXTAREA");
    expect(textarea.value).toBe("你好");
    expect(view.host.querySelector("label")?.getAttribute("for")).toBe(textarea.id);
    await fill(textarea, "你好 @alice ");
    expect(formRef.current?.getFieldValue("body")).toBe("你好 @alice ");
  });

  it("校验失败:出错态 + aria-invalid", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef} name="note">
        <FormField name="body" label="备注" rules={[{ required: true }]}>
          <FieldMentions options={PEOPLE} testId="body" />
        </FormField>
      </TestForm>,
    );
    await validate(formRef);
    expect(view.host.querySelector(".ant-mentions-status-error")).not.toBeNull();
    expect(byTestId(view.host, "body").getAttribute("aria-invalid")).toBe("true");
  });

  it("Form disabled:文本框禁用;自己写 disabled 也生效", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <Form disabled name="locked">
          <FormField name="body" label="备注">
            <FieldMentions options={PEOPLE} testId="body" />
          </FormField>
        </Form>
        <FieldMentions options={PEOPLE} disabled testId="own" />
      </EasyAntdProviderZh>,
    );
    expect((byTestId(view.host, "body") as HTMLTextAreaElement).disabled).toBe(true);
    expect((byTestId(view.host, "own") as HTMLTextAreaElement).disabled).toBe(true);
  });

});

describe("FieldMentions 候选过滤与浮层", () => {
  it("缺省过滤同时匹配文本 label:输入 @Zhang 命中 value 为 alice 的候选", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldMentions options={[{ value: "alice", label: "Alice Zhang" }, { value: "bob", label: "Bob Li" }]} testId="body" />
      </EasyAntdProviderZh>,
    );
    await typeTrigger(byTestId(view.host, "body") as HTMLTextAreaElement, "@Zhang");
    const items = Array.from(document.querySelectorAll(".ant-mentions-dropdown-menu-item")).map((node) => node.textContent);
    expect(items).toEqual(["Alice Zhang"]);
  });

  it("缺省过滤走中文匹配:中文 label 按汉字命中,带 subject 时按拼音 / 首字母命中,全角输入折叠", async () => {
    const options = [
      { value: "wxm", label: "王小明", subject: { name: "王小明", namePinyin: "wangxiaoming", namePinyinInitials: "wxm" } },
      { value: "u2", label: "张三" },
    ];
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldMentions options={options} testId="body" />
      </EasyAntdProviderZh>,
    );
    const textarea = byTestId(view.host, "body") as HTMLTextAreaElement;
    const items = () => Array.from(document.querySelectorAll(".ant-mentions-dropdown-menu-item")).map((node) => node.textContent);
    await typeTrigger(textarea, "@张");
    expect(items()).toEqual(["张三"]);
    await typeTrigger(textarea, "@xiaoming");
    expect(items()).toEqual(["王小明"]);
    await typeTrigger(textarea, "@ＷＸＭ");
    expect(items()).toEqual(["王小明"]);
  });

  it("宿主 filterOption 优先于缺省中文匹配", async () => {
    const filterOption = vi.fn(() => true);
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldMentions options={[{ value: "wxm", label: "王小明" }, { value: "u2", label: "张三" }]} filterOption={filterOption} testId="body" />
      </EasyAntdProviderZh>,
    );
    await typeTrigger(byTestId(view.host, "body") as HTMLTextAreaElement, "@zz");
    expect(filterOption).toHaveBeenCalled();
    expect(Array.from(document.querySelectorAll(".ant-mentions-dropdown-menu-item")).map((node) => node.textContent)).toEqual(["王小明", "张三"]);
  });

  it("候选展开时文本框报告 aria-expanded;第一次 Esc 只收候选,第二次才关对话框", async () => {
    const onClose = vi.fn();
    view = await mount(
      <Dialog open onClose={onClose} title="编辑" testId="dlg">
        <FieldMentions options={PEOPLE} testId="body" />
      </Dialog>,
    );
    const textarea = byTestId(document.body, "body") as HTMLTextAreaElement;
    expect(textarea.getAttribute("aria-expanded")).toBe("false");
    await typeTrigger(textarea, "@");
    expect(document.querySelector(".ant-mentions-dropdown")).not.toBeNull();
    expect(textarea.getAttribute("aria-expanded")).toBe("true");
    await esc(textarea);
    expect(onClose).not.toHaveBeenCalled();
    expect(document.querySelector(".ant-mentions-measure")).toBeNull();
    expect(textarea.getAttribute("aria-expanded")).toBe("false");
    await esc(textarea);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("onSearch 同步改宿主状态(loading)、宿主每次渲染给新的 ref:候选展开照样报告,第一次 Esc 不关对话框", async () => {
    const onClose = vi.fn();
    function Host() {
      const [loading, setLoading] = useState(false);
      return (
        <Dialog open onClose={onClose} title="编辑" testId="dlg">
          <FieldMentions options={PEOPLE} testId="body" loading={loading} onSearch={() => setLoading(true)} ref={(node) => void node} />
        </Dialog>
      );
    }
    view = await mount(<Host />);
    const textarea = byTestId(document.body, "body") as HTMLTextAreaElement;
    await typeTrigger(textarea, "@");
    expect(document.querySelector(".ant-mentions-measure")).not.toBeNull();
    expect(textarea.getAttribute("aria-expanded")).toBe("true");
    await esc(textarea);
    expect(onClose).not.toHaveBeenCalled();
    expect(textarea.getAttribute("aria-expanded")).toBe("false");
  });
});

async function typeTrigger(textarea: HTMLTextAreaElement, text: string): Promise<void> {
  await act(async () => textarea.focus());
  await fill(textarea, text);
  await act(async () => {
    textarea.setSelectionRange(text.length, text.length);
    textarea.dispatchEvent(new KeyboardEvent("keyup", { key: text.slice(-1), bubbles: true, cancelable: true }));
  });
  await settle(50);
}

async function esc(target: EventTarget): Promise<void> {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", keyCode: 27, which: 27, bubbles: true, cancelable: true } as KeyboardEventInit));
  });
  await settle(20);
}

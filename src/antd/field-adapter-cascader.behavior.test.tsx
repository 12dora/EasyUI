// @vitest-environment happy-dom
/**
 * 用户风险:级联选择在 FormField 里取不到 / 写不回路径值、清空不是 null、异步加载不触发、禁用被 Form 覆盖、
 * 下拉展开时 Esc 直接关了对话框。渲染真实 antd Cascader(不 mock)。
 */
import { Form } from "antd";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Dialog } from "../primitives/dialog";
import { FieldCascader, type FieldCascaderOption } from "./field-adapter-cascader";
import { FormField } from "./form-field";
import { TestForm, type FormRef } from "./form-field-test-support";
import { EasyAntdProviderZh } from "./provider-zh";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

const TREE: FieldCascaderOption[] = [
  {
    value: "zj",
    label: "浙江",
    children: [
      { value: "hz", label: "杭州" },
      { value: "nb", label: "宁波" },
    ],
  },
  { value: "js", label: "江苏", children: [{ value: "nj", label: "南京" }] },
];

/** rc-trigger 在 mousedown 判定:发完整指针序列。 */
async function press(element: Element): Promise<void> {
  await act(async () => {
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
      element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
    }
  });
  await settle(50);
}

async function esc(target: EventTarget): Promise<void> {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", keyCode: 27, which: 27, bubbles: true, cancelable: true } as KeyboardEventInit));
  });
  await settle(20);
}

function menuItem(text: string): HTMLElement {
  const item = Array.from(document.querySelectorAll<HTMLElement>(".ant-cascader-menu-item")).find((node) => node.textContent === text);
  if (!item) throw new Error(`no menu item ${text}`);
  return item;
}

function selector(host: HTMLElement): HTMLElement {
  const root = host.querySelector<HTMLElement>(".ant-select");
  if (!root) throw new Error("no cascader");
  return root;
}

describe("FieldCascader", () => {
  it("在 FormField 里:初始路径显示成标签,Field 的 id 落到输入框,缺省占位随语言", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef} name="area">
        <FormField name="area" label="区域" initialValue={["zj", "hz"]}>
          <FieldCascader options={TREE} testId="area" />
        </FormField>
        <FormField name="empty" label="备用">
          <FieldCascader options={TREE} testId="empty" />
        </FormField>
      </TestForm>,
    );
    expect(selector(view.host).textContent).toContain("杭州");
    const label = view.host.querySelector("label");
    expect(view.host.querySelector(`input[id="${label?.getAttribute("for")}"]`)).not.toBeNull();
    expect(byTestId(view.host, "empty").textContent).toContain("请选择");
  });

  it("选到叶子:Form 拿到路径数组,onChange 带选项路径", async () => {
    const onChange = vi.fn();
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef} name="area">
        <FormField name="area" label="区域">
          <FieldCascader options={TREE} testId="area" onChange={onChange} />
        </FormField>
      </TestForm>,
    );
    await press(selector(view.host));
    await click(menuItem("浙江"));
    await click(menuItem("杭州"));
    expect(formRef.current?.getFieldValue("area")).toEqual(["zj", "hz"]);
    expect(onChange).toHaveBeenCalledWith(["zj", "hz"], expect.arrayContaining([expect.objectContaining({ value: "zj" }), expect.objectContaining({ value: "hz" })]));
  });

  it("changeOnSelect:选到非叶子节点即生效", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef} name="area">
        <FormField name="area" label="区域">
          <FieldCascader options={TREE} changeOnSelect testId="area" />
        </FormField>
      </TestForm>,
    );
    await press(selector(view.host));
    await click(menuItem("江苏"));
    expect(formRef.current?.getFieldValue("area")).toEqual(["js"]);
  });

  it("清空回 null", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef} name="area">
        <FormField name="area" label="区域" initialValue={["zj", "hz"]}>
          <FieldCascader options={TREE} testId="area" />
        </FormField>
      </TestForm>,
    );
    const clear = view.host.querySelector(".ant-select-clear");
    if (!clear) throw new Error("no clear");
    await press(clear);
    expect(formRef.current?.getFieldValue("area")).toBeNull();
  });

});

describe("FieldCascader 受控、多选与禁用", () => {
  it("受控 value=null:宿主拒绝选择时控件保持为空", async () => {
    const onChange = vi.fn();
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldCascader options={TREE} value={null} onChange={onChange} testId="area" />
      </EasyAntdProviderZh>,
    );
    await press(selector(view.host));
    await click(menuItem("浙江"));
    await click(menuItem("杭州"));
    expect(onChange).toHaveBeenCalledWith(["zj", "hz"], expect.anything());
    expect(selector(view.host).textContent).not.toContain("杭州");
    expect(selector(view.host).textContent).toContain("请选择");
  });

  it("多选受控 value=null:同样保持为空", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldCascader multiple options={TREE} value={null} testId="multi" />
      </EasyAntdProviderZh>,
    );
    expect(selector(view.host).textContent).toContain("请选择");
  });

  it("loadData:选中未加载的节点时回调选项路径", async () => {
    const loadData = vi.fn();
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldCascader options={[{ value: "a", label: "甲", isLeaf: false }]} loadData={loadData} testId="lazy" />
      </EasyAntdProviderZh>,
    );
    await press(selector(view.host));
    await click(menuItem("甲"));
    expect(loadData).toHaveBeenCalledWith([expect.objectContaining({ value: "a" })]);
  });

  it("多选:初始路径显示成标签", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldCascader multiple options={TREE} value={[["zj", "hz"], ["js", "nj"]]} testId="multi" />
      </EasyAntdProviderZh>,
    );
    const text = selector(view.host).textContent ?? "";
    expect(text).toContain("杭州");
    expect(text).toContain("南京");
  });

  it("Form disabled:控件禁用;自己写 disabled 也生效", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <Form disabled name="locked">
          <FormField name="area" label="区域">
            <FieldCascader options={TREE} testId="area" />
          </FormField>
        </Form>
        <FieldCascader options={TREE} disabled testId="own" />
      </EasyAntdProviderZh>,
    );
    const roots = view.host.querySelectorAll(".ant-select");
    expect(roots[0]?.classList.contains("ant-select-disabled")).toBe(true);
    expect(roots[1]?.classList.contains("ant-select-disabled")).toBe(true);
  });

  it("下拉展开时第一次 Esc 只收下拉,第二次才关对话框", async () => {
    const onClose = vi.fn();
    view = await mount(
      <Dialog open onClose={onClose} title="编辑" testId="dlg">
        <FieldCascader options={TREE} testId="area" />
      </Dialog>,
    );
    const input = document.querySelector<HTMLInputElement>("input[role='combobox']");
    if (!input) throw new Error("no input");
    await act(async () => input.focus());
    await press(document.querySelector(".ant-select") as HTMLElement);
    expect(document.querySelector(".ant-cascader-dropdown, .ant-select-dropdown")).not.toBeNull();
    await esc(input);
    expect(onClose).not.toHaveBeenCalled();
    await esc(input);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

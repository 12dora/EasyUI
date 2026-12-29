// @vitest-environment happy-dom
/**
 * 用户风险:提交后服务端说「方向 / 周期 / 比例 / 颜色 / 成员」有错,`scrollToField(..., { focus: true })`
 * 滚过去了焦点却没进控件,键盘用户还得自己找。钉住五个组合控件的焦点句柄:经 FormField 登记后,
 * `form.focusField` 与 `scrollToField({ focus: true })` 都把焦点送进控件里。
 */
import { Form, type FormInstance } from "antd";
import { act, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldTransfer } from "./field-adapter-transfer";
import { FieldChoiceList, FieldSegmented } from "./field-adapters-choice";
import { FieldColorPicker, FieldSlider } from "./field-adapters-more";
import { FormField } from "./form-field";
import { EasyAntdProviderZh } from "./provider-zh";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
beforeEach(() => installReducedMotion());
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

const CONTROLS: Array<[string, ReactElement]> = [
  ["FieldSegmented", <FieldSegmented key="s" options={[{ value: "in", label: "进口" }, { value: "out", label: "出口" }]} testId="ctl" />],
  ["FieldChoiceList", <FieldChoiceList key="c" options={[{ value: "a", title: "按月" }, { value: "b", title: "按年" }]} testId="ctl" />],
  ["FieldSlider", <FieldSlider key="r" testId="ctl" />],
  ["FieldColorPicker", <FieldColorPicker key="p" testId="ctl" />],
  ["FieldTransfer", <FieldTransfer key="t" options={[{ key: "u1", name: "张三" }, { key: "u2", name: "李四" }]} testId="ctl" />],
];

async function mountField(control: ReactElement): Promise<{ form: FormInstance; root: HTMLElement }> {
  const ref: { current: FormInstance | null } = { current: null };
  function Host() {
    const [form] = Form.useForm();
    ref.current = form;
    return (
      <EasyAntdProviderZh layer={false}>
        <Form form={form} name="focus">
          <FormField name="target" label="目标" testId="field">
            {control}
          </FormField>
        </Form>
      </EasyAntdProviderZh>
    );
  }
  view = await mount(<Host />);
  return { form: ref.current!, root: view.host.querySelector<HTMLElement>("[data-test-id='field']") ?? view.host };
}

describe.each(CONTROLS)("%s focus handle", (_name, control) => {
  it("form.focusField moves focus inside the control", async () => {
    const { form, root } = await mountField(control);
    await act(async () => form.focusField("target"));
    expect(document.activeElement).not.toBe(document.body);
    expect(root.contains(document.activeElement)).toBe(true);
  });

  it("scrollToField({ focus: true }) also focuses it", async () => {
    const { form, root } = await mountField(control);
    await act(async () => form.scrollToField("target", { focus: true }));
    await settle();
    expect(root.contains(document.activeElement)).toBe(true);
  });
});

describe("focus handle 落在选中项", () => {
  const SELECTED: Array<[string, ReactElement]> = [
    ["FieldSegmented", <FieldSegmented key="s" options={[{ value: "in", label: "进口" }, { value: "out", label: "出口" }]} testId="ctl" />],
    ["FieldChoiceList", <FieldChoiceList key="c" options={[{ value: "a", title: "按月" }, { value: "b", title: "按年" }]} testId="ctl" />],
  ];

  it.each(SELECTED)("%s:第二项选中时 focusField 聚焦第二项", async (name, control) => {
    const { form, root } = await mountField(control);
    await act(async () => form.setFieldValue("target", name === "FieldSegmented" ? "out" : "b"));
    await settle();
    await act(async () => form.focusField("target"));
    expect(root.contains(document.activeElement)).toBe(true);
    const text = (document.activeElement?.closest("label, [role=radio], [role=option]") ?? document.activeElement)?.textContent ?? "";
    expect(text).toMatch(/出口|按年/);
  });
});

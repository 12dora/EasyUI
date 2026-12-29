// @vitest-environment happy-dom
/**
 * 用户风险:时间区间在 FormField 里显示 / 写回的不是 "HH:mm" 字符串对、两个输入框共用一个 testId、
 * 占位不随语言、清空不是 null、禁用被 Form 覆盖、面板展开时 Esc 直接关了对话框。渲染真实 antd(不 mock)。
 */
import { Form } from "antd";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Dialog } from "../primitives/dialog";
import { FieldTimeRangePicker } from "./field-adapter-time-range";
import { FormField } from "./form-field";
import { TestForm, type FormRef } from "./form-field-test-support";
import { EasyAntdProviderEn } from "./provider-en";
import { EasyAntdProviderZh } from "./provider-zh";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

/** rc-trigger 在 mousedown 判定:发完整指针序列。 */
async function press(element: Element): Promise<void> {
  await act(async () => {
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
      element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
    }
  });
  await settle(50);
}

async function key(target: Element, name: string): Promise<void> {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: name, keyCode: name === "Escape" ? 27 : 13, which: name === "Escape" ? 27 : 13, bubbles: true, cancelable: true } as KeyboardEventInit));
  });
  await settle(20);
}

describe("FieldTimeRangePicker", () => {
  it("在 FormField 里:显示 HH:mm 两端,testId 分别落在两个输入框,标签指向开始框", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef} name="shift">
        <FormField name="hours" label="班次" initialValue={["09:00", "18:30"]}>
          <FieldTimeRangePicker testId="hours" />
        </FormField>
      </TestForm>,
    );
    const start = byTestId(view.host, "hours-start") as HTMLInputElement;
    const end = byTestId(view.host, "hours-end") as HTMLInputElement;
    expect(start.value).toBe("09:00");
    expect(end.value).toBe("18:30");
    expect(view.host.querySelector("[data-test-id='hours']")).toBeNull();
    expect(view.host.querySelector("label")?.getAttribute("for")).toBe(start.id);
  });

  it("无关的重渲染:不再扫描输入框;testId 变了才重写两个框的 test id", async () => {
    view = await mount(<FieldTimeRangePicker testId="hours" className="a" />);
    const scans: Element[] = [];
    const original = Element.prototype.querySelectorAll;
    const spy = vi.spyOn(Element.prototype, "querySelectorAll").mockImplementation(function (this: Element, selector: string) {
      if (selector === "input") scans.push(this);
      return original.call(this, selector);
    });
    try {
      await view.rerender(<FieldTimeRangePicker testId="hours" className="b" />);
      await view.rerender(<FieldTimeRangePicker testId="hours" className="c" />);
      expect(scans.filter((el) => el.classList.contains("ant-picker"))).toHaveLength(0);
      await view.rerender(<FieldTimeRangePicker testId="shift" className="c" />);
      expect(byTestId(view.host, "shift-start")).toBeTruthy();
      expect(byTestId(view.host, "shift-end")).toBeTruthy();
    } finally {
      spy.mockRestore();
    }
  });

  it("输入两端并回车:Form 拿到 [HH:mm, HH:mm];清空回 null", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef} name="shift">
        <FormField name="hours" label="班次">
          <FieldTimeRangePicker testId="hours" allowClear />
        </FormField>
      </TestForm>,
    );
    const start = byTestId(view.host, "hours-start") as HTMLInputElement;
    await act(async () => start.focus());
    await press(start);
    await fill(start, "10:15");
    await key(start, "Enter");
    const end = byTestId(view.host, "hours-end") as HTMLInputElement;
    await fill(end, "11:30");
    await key(end, "Enter");
    expect(formRef.current?.getFieldValue("hours")).toEqual(["10:15", "11:30"]);
    const clear = view.host.querySelector(".ant-picker-clear");
    if (!clear) throw new Error("no clear");
    await press(clear);
    expect(formRef.current?.getFieldValue("hours")).toBeNull();
  });

  it("占位随语言,labels 可覆盖", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldTimeRangePicker testId="zh" />
      </EasyAntdProviderZh>,
    );
    expect((byTestId(view.host, "zh-start") as HTMLInputElement).placeholder).toBe("开始时间");
    expect((byTestId(view.host, "zh-end") as HTMLInputElement).placeholder).toBe("结束时间");
    await view.rerender(
      <EasyAntdProviderEn layer={false}>
        <FieldTimeRangePicker testId="en" locale="en" />
        <FieldTimeRangePicker testId="custom" locale="en" labels={{ start: "From" }} />
      </EasyAntdProviderEn>,
    );
    expect((byTestId(view.host, "en-start") as HTMLInputElement).placeholder).toBe("Start time");
    expect((byTestId(view.host, "en-end") as HTMLInputElement).placeholder).toBe("End time");
    expect((byTestId(view.host, "custom-start") as HTMLInputElement).placeholder).toBe("From");
  });

});

describe("FieldTimeRangePicker 可访问性与禁用", () => {
  it("两个输入框的可访问名称各自独立:带组名时「组名 开始 / 结束时间」,无组名时随语言并带上 Field 标签", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldTimeRangePicker testId="named" aria-label="营业时间" />
        <Form name="shift">
          <FormField name="hours" label="班次">
            <FieldTimeRangePicker testId="field" />
          </FormField>
        </Form>
      </EasyAntdProviderZh>,
    );
    expect(byTestId(view.host, "named-start").getAttribute("aria-label")).toBe("营业时间 开始时间");
    expect(byTestId(view.host, "named-end").getAttribute("aria-label")).toBe("营业时间 结束时间");
    const start = byTestId(view.host, "field-start");
    const end = byTestId(view.host, "field-end");
    expect(start.getAttribute("aria-label")).toBe("开始时间");
    expect(end.getAttribute("aria-label")).toBe("结束时间");
    const labelId = view.host.querySelector("label")?.id;
    expect(labelId).toBeTruthy();
    expect(end.getAttribute("aria-labelledby")).toBe(`${labelId} ${end.id}`);
    await view.rerender(
      <EasyAntdProviderEn layer={false}>
        <FieldTimeRangePicker testId="en" locale="en" aria-label="Hours" />
      </EasyAntdProviderEn>,
    );
    expect(byTestId(view.host, "en-end").getAttribute("aria-label")).toBe("Hours End time");
  });

  it("FormField 里后来才给 aria-label(不重挂):两个框撤掉 Field 标签的 aria-labelledby,名称只取组名", async () => {
    const node = (ariaLabel?: string) => (
      <EasyAntdProviderZh layer={false}>
        <Form name="shift">
          <FormField name="hours" label="班次">
            <FieldTimeRangePicker testId="late" aria-label={ariaLabel} />
          </FormField>
        </Form>
      </EasyAntdProviderZh>
    );
    view = await mount(node());
    const start = byTestId(view.host, "late-start");
    const end = byTestId(view.host, "late-end");
    expect(end.getAttribute("aria-labelledby")).toBeTruthy();
    await view.rerender(node("营业时间"));
    expect(byTestId(view.host, "late-start")).toBe(start);
    for (const [input, text] of [
      [start, "营业时间 开始时间"],
      [end, "营业时间 结束时间"],
    ] as const) {
      expect(input.getAttribute("aria-label")).toBe(text);
      expect(input.getAttribute("aria-labelledby")).toBeNull();
    }
  });

  it("onBlur 转给输入框:FormField validateTrigger=onBlur 能在失焦时校验", async () => {
    const onBlur = vi.fn();
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldTimeRangePicker testId="hours" onBlur={onBlur} />
      </EasyAntdProviderZh>,
    );
    const start = byTestId(view.host, "hours-start") as HTMLInputElement;
    await act(async () => start.focus());
    await act(async () => start.blur());
    await settle(20);
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it("Form disabled:两个输入框都禁用;自己写 disabled 也生效", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <Form disabled name="locked">
          <FormField name="hours" label="班次">
            <FieldTimeRangePicker testId="hours" />
          </FormField>
        </Form>
        <FieldTimeRangePicker testId="own" disabled />
      </EasyAntdProviderZh>,
    );
    for (const id of ["hours-start", "hours-end", "own-start", "own-end"]) {
      expect((byTestId(view.host, id) as HTMLInputElement).disabled).toBe(true);
    }
  });

  it("面板展开时第一次 Esc 只收面板,第二次才关对话框", async () => {
    const onClose = vi.fn();
    view = await mount(
      <Dialog open onClose={onClose} title="编辑" testId="dlg">
        <FieldTimeRangePicker testId="hours" />
      </Dialog>,
    );
    const start = document.querySelector<HTMLInputElement>("[data-test-id='hours-start']");
    if (!start) throw new Error("no input");
    await act(async () => start.focus());
    await press(start);
    expect(document.querySelector(".ant-picker-dropdown")).not.toBeNull();
    await key(start, "Escape");
    expect(onClose).not.toHaveBeenCalled();
    await key(start, "Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

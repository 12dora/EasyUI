// @vitest-environment happy-dom
/**
 * 用户风险:标签输入的回车 / 分隔符 / 粘贴 / 失焦落标签、超长拒收,时间与颜色选择回写 Form 的值,
 * 下拉 / 面板展开时 Esc 先收浮层再关对话框。渲染真实 antd(不 mock)。纯函数与静态渲染见 field-adapters-more.behavior.test.tsx。
 */
import { Form, type FormInstance } from "antd";
import { act, createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Dialog } from "../primitives/dialog";
import { Field } from "../primitives/field";
import { FieldColorPicker, FieldSlider, FieldTagInput, FieldTimePicker, hexOf } from "./field-adapters-more";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

async function key(target: Element, name: string): Promise<void> {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
  });
}

async function esc(target: EventTarget): Promise<void> {
  await act(async () => {
    // rc-select 的下拉按 keyCode 判定 Esc
    target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", keyCode: 27, which: 27, bubbles: true, cancelable: true } as KeyboardEventInit));
  });
  await settle(20);
}

/** rc-trigger 在 mousedown 判定:发完整指针序列。 */
async function press(element: Element): Promise<void> {
  await act(async () => {
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
      element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
    }
  });
  await settle(50);
}

type FormValues = { tags?: string[]; time?: string | null; color?: string };

async function mountForm(node: React.ReactNode, initialValues: FormValues = {}) {
  const form = createRef<FormInstance<FormValues>>();
  view = await mount(
    <Form ref={form} initialValues={initialValues}>
      {node}
    </Form>,
  );
  return form;
}

function tagInput(): HTMLInputElement {
  const input = view!.host.querySelector<HTMLInputElement>("input");
  if (!input) throw new Error("no input");
  return input;
}

describe("FieldTagInput 交互(antd Form.Item)", () => {
  it("回车落成标签;去空白、去重;Form 拿到 string[],Form.Item 的 id 落到输入框", async () => {
    const form = await mountForm(
      <Form.Item name="tags" label="标签">
        <FieldTagInput testId="tags" />
      </Form.Item>,
    );
    expect(tagInput().id).toBe("tags");
    await fill(tagInput(), "  华东 ");
    await key(tagInput(), "Enter");
    await fill(tagInput(), "华东");
    await key(tagInput(), "Enter");
    expect(form.current?.getFieldValue("tags")).toEqual(["华东"]);
    expect(byTestId(view!.host, "tags-tag-0").textContent).toContain("华东");
  });

  it("分隔符拆成多个标签", async () => {
    const form = await mountForm(
      <Form.Item name="tags">
        <FieldTagInput testId="tags" />
      </Form.Item>,
    );
    await fill(tagInput(), "甲，乙、丙;");
    expect(form.current?.getFieldValue("tags")).toEqual(["甲", "乙", "丙"]);
  });

  it("粘贴含分隔符的文字:一次拆成多个标签", async () => {
    const form = await mountForm(
      <Form.Item name="tags">
        <FieldTagInput testId="tags" />
      </Form.Item>,
    );
    const input = tagInput();
    const data = new DataTransfer();
    data.setData("text", "甲,乙\n丙");
    await act(async () => {
      input.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    });
    // 浏览器把粘贴进单行输入框的换行换成空格;rc-select 按 paste 记下的原文还原换行再拆分。
    await fill(input, "甲,乙 丙");
    expect(form.current?.getFieldValue("tags")).toEqual(["甲", "乙", "丙"]);
  });

  it("失焦:未回车的文字也落成标签", async () => {
    const form = await mountForm(
      <Form.Item name="tags">
        <FieldTagInput testId="tags" />
      </Form.Item>,
    );
    const input = tagInput();
    await act(async () => input.focus());
    await fill(input, "华南");
    await act(async () => input.blur());
    await settle(30);
    expect(form.current?.getFieldValue("tags")).toEqual(["华南"]);
  });

  it("超长:不收、文字留在输入框、行内错误经 aria-describedby 关联;外部改值后提示消失", async () => {
    const form = await mountForm(
      <Form.Item name="tags">
        <FieldTagInput testId="tags" maxLength={3} />
      </Form.Item>,
      { tags: ["甲"] },
    );
    await fill(tagInput(), "一二三四");
    await key(tagInput(), "Enter");
    expect(form.current?.getFieldValue("tags")).toEqual(["甲"]);
    const message = byTestId(view!.host, "tags-message");
    expect(message.textContent).toBe("单个不超过 3 字");
    expect(tagInput().value).toBe("一二三四");
    expect(tagInput().getAttribute("aria-describedby")).toContain(message.id);
    await act(async () => form.current?.setFieldsValue({ tags: ["乙"] }));
    expect(byTestId(view!.host, "tags-message").textContent).toBe("");
  });

  it("已有超长标签:添加合法标签、删掉另一个标签都不丢它;新输入的超长文字照常拒收", async () => {
    const legacy = "一二三四五";
    const form = await mountForm(
      <Form.Item name="tags">
        <FieldTagInput testId="tags" maxLength={3} />
      </Form.Item>,
      { tags: [legacy, "安全"] },
    );
    expect(byTestId(view!.host, "tags-tag-0").textContent).toContain(legacy);
    await fill(tagInput(), "培训");
    await key(tagInput(), "Enter");
    expect(form.current?.getFieldValue("tags")).toEqual([legacy, "安全", "培训"]);
    const close = byTestId(view!.host, "tags-tag-1").querySelector(".ant-tag-close-icon");
    if (!close) throw new Error("no close icon");
    await press(close);
    expect(form.current?.getFieldValue("tags")).toEqual([legacy, "培训"]);
    expect(tagInput().value).toBe("");
    await fill(tagInput(), "六七八九");
    await key(tagInput(), "Enter");
    expect(form.current?.getFieldValue("tags")).toEqual([legacy, "培训"]);
    expect(tagInput().value).toBe("六七八九");
    expect(byTestId(view!.host, "tags-message").textContent).toBe("单个不超过 3 字");
  });

  it("suggestions:下拉展开时第一次 Esc 只收下拉,第二次才关对话框", async () => {
    const dialogClose = vi.fn();
    const openChange = vi.fn();
    view = await mount(
      <Dialog open onClose={dialogClose} title="编辑" testId="dlg">
        <FieldTagInput testId="tags" suggestions={["华东", "华北"]} onOpenChange={openChange} />
      </Dialog>,
    );
    const input = document.querySelector<HTMLInputElement>("[data-test-id='tags'] input, input");
    if (!input) throw new Error("no input");
    await act(async () => input.focus());
    await press(document.querySelector(".ant-select") ?? input);
    expect(document.querySelector(".ant-select-dropdown")).not.toBeNull();
    await esc(input);
    expect(dialogClose).not.toHaveBeenCalled();
    expect(openChange.mock.calls).toEqual([[true], [false]]);
    await esc(input);
    expect(dialogClose).toHaveBeenCalledTimes(1);
  });
});

describe("FieldTimePicker 交互", () => {
  it("输入时间 → Form 拿到 HH:mm;清空 → null", async () => {
    const form = await mountForm(
      <Form.Item name="time">
        <FieldTimePicker testId="time" allowClear />
      </Form.Item>,
      { time: "09:00:00" },
    );
    const input = tagInput();
    expect(input.value).toBe("09:00");
    await act(async () => input.focus());
    await press(input);
    await fill(input, "10:15");
    await key(input, "Enter");
    await settle(20);
    expect(form.current?.getFieldValue("time")).toBe("10:15");
    const clear = view!.host.querySelector(".ant-picker-clear");
    if (!clear) throw new Error("no clear");
    await press(clear);
    expect(form.current?.getFieldValue("time")).toBeNull();
  });

  it("面板展开时第一次 Esc 只收面板,第二次才关对话框", async () => {
    const dialogClose = vi.fn();
    view = await mount(
      <Dialog open onClose={dialogClose} title="编辑" testId="dlg">
        <FieldTimePicker testId="time" />
      </Dialog>,
    );
    const input = document.querySelector<HTMLInputElement>("[data-test-id='time'] input, input[data-test-id='time']");
    if (!input) throw new Error("no input");
    await act(async () => input.focus());
    await press(input);
    expect(document.querySelector(".ant-picker-dropdown")).not.toBeNull();
    await esc(input);
    expect(dialogClose).not.toHaveBeenCalled();
    await esc(input);
    expect(dialogClose).toHaveBeenCalledTimes(1);
  });
});

describe("FieldColorPicker 交互", () => {
  it("hexOf:去 alpha、大写;与原值只差大小写时原样返回", () => {
    expect(hexOf("#1f5eff80", null)).toBe("#1F5EFF");
    expect(hexOf("#1f5eff", "#1f5eff")).toBe("#1f5eff");
  });

  it("点预设色 → Form 拿到 #RRGGBB;面板 Esc 先收面板", async () => {
    const dialogClose = vi.fn();
    const form = createRef<FormInstance<FormValues>>();
    view = await mount(
      <Dialog open onClose={dialogClose} title="编辑" testId="dlg">
        <Form ref={form}>
          <Form.Item name="color">
            <FieldColorPicker testId="color" />
          </Form.Item>
        </Form>
      </Dialog>,
    );
    const trigger = document.querySelector("[data-test-id='color']");
    if (!trigger) throw new Error("no trigger");
    await press(trigger);
    const swatch = document.querySelector(".ant-color-picker-presets-color");
    if (!swatch) throw new Error("no preset");
    await press(swatch);
    expect(form.current?.getFieldValue("color")).toBe("#1F5EFF");
    await esc(document.activeElement ?? document.body);
    expect(dialogClose).not.toHaveBeenCalled();
    await esc(document.activeElement ?? document.body);
    expect(dialogClose).toHaveBeenCalledTimes(1);
  });
});

describe("FieldSlider 错误态", () => {
  it("Field 的 aria-describedby / aria-invalid 落到手柄", async () => {
    view = await mount(
      <Field label="折扣" error="超出范围">
        <FieldSlider testId="slider" value={30} />
      </Field>,
    );
    const handle = view.host.querySelector("[role='slider']") as HTMLElement;
    expect(handle.getAttribute("aria-invalid")).toBe("true");
    expect(handle.getAttribute("aria-describedby")).toContain("-error");
  });
});

describe("FieldSlider 数字框按步长十进制舍入", () => {
  it("step 0.01 键入 1.005 回传 1.01(不按二进制近似值舍成 1)", async () => {
    const onChange = vi.fn();
    view = await mount(<FieldSlider aria-label="系数" testId="ratio" min={0} max={10} step={0.01} value={1} onChange={onChange} withInput />);
    const box = byTestId(view.host, "ratio-input");
    const field = (box.querySelector("input") ?? box) as HTMLInputElement;
    await fill(field, "1.005");
    expect(onChange).toHaveBeenLastCalledWith(1.01);
  });
});

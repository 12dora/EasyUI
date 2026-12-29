// @vitest-environment happy-dom
/**
 * 用户风险:建议框把用户自由输入的文字吞掉(变成「只能选」);拼音搜不到建议;远程建议每敲一个字打一次接口、
 * 旧请求晚到覆盖新结果;失败时下拉一片空白;对话框里按 Esc 连对话框一起关掉。渲染真实 antd AutoComplete。
 */
import { Form, type FormInstance } from "antd";
import { act, createRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Dialog } from "../primitives/dialog";
import { Field } from "../primitives/field";
import { FormField } from "./form-field";
import { FieldAutoComplete, type FieldAutoCompleteItem, type FieldAutoCompleteProps, type FieldAutoCompleteSuggest } from "./field-adapter-autocomplete";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DEBOUNCE = 30;
const CITIES: FieldAutoCompleteItem[] = [
  { value: "上海", namePinyin: "shanghai", namePinyinInitials: "sh" },
  { value: "深圳", namePinyin: "shenzhen", namePinyinInitials: "sz" },
  "Boston",
];

let view: MountedView | null = null;
beforeEach(() => installReducedMotion());
afterEach(async () => {
  vi.useRealTimers();
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function Harness(props: Omit<FieldAutoCompleteProps, "value" | "onChange"> & { spy?: (value: string) => void }) {
  const { spy, ...rest } = props;
  const [value, setValue] = useState("");
  return (
    <FieldAutoComplete
      {...rest}
      value={value}
      onChange={(next) => {
        setValue(next);
        spy?.(next);
      }}
    />
  );
}

function input(): HTMLInputElement {
  const el = view?.host.querySelector<HTMLInputElement>("input");
  if (!el) throw new Error("missing input");
  return el;
}

async function type(text: string) {
  const el = input();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(el, text);
  await act(async () => {
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}

/** 敲字但不等真实时间:配合 `vi.useFakeTimers` 精确控制防抖。 */
async function typeNow(text: string) {
  const el = input();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(el, text);
  await act(async () => {
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

async function wait(ms: number) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
  await settle();
}

function optionTexts(): string[] {
  return Array.from(document.body.querySelectorAll(".ant-select-item-option")).map((el) => el.textContent ?? "");
}

function status(): HTMLElement | null {
  return document.body.querySelector<HTMLElement>("[data-test-id='city-status']");
}

describe("FieldAutoComplete — static options", () => {
  it("keeps free text as the value", async () => {
    const spy = vi.fn();
    view = await mount(<Harness options={CITIES} spy={spy} testId="city" />);
    await type("杭州");
    expect(spy).toHaveBeenLastCalledWith("杭州");
    expect(input().value).toBe("杭州");
  });

  it("filters by pinyin initials and marks the hit", async () => {
    view = await mount(<Harness options={CITIES} testId="city" />);
    await type("sz");
    expect(optionTexts()).toEqual(["深圳"]);
    const marks = Array.from(document.body.querySelectorAll(".ant-select-item-option mark[data-part='hit']")).map((el) => el.textContent);
    expect(marks).toEqual(["深圳"]);
  });

  it("filterOption={false} lists every option", async () => {
    view = await mount(<Harness options={CITIES} filterOption={false} testId="city" />);
    await type("bos");
    expect(optionTexts()).toEqual(["上海", "深圳", "Boston"]);
  });

  it("wires into Field: id and data-test-id land on the control", async () => {
    view = await mount(
      <Field label="城市" error="必填">
        <Harness options={CITIES} testId="city" />
      </Field>,
    );
    const label = view.host.querySelector("label");
    expect(label?.getAttribute("for")).toBe(input().id);
    expect(input().getAttribute("aria-invalid")).toBe("true");
    expect(view.host.querySelector("[data-test-id='city']")).not.toBeNull();
  });
});

describe("FieldAutoComplete — description(次行)", () => {
  const MODELS: FieldAutoCompleteItem[] = [
    { value: "SKU-100", description: "ITEM-100 · 千克" },
    { value: "SKU-200", description: "ITEM-200 · 吨" },
    "自由型号",
  ];

  it("下拉里主行是值、次行是淡色说明;值仍是纯字符串", async () => {
    const spy = vi.fn();
    const onSelect = vi.fn();
    view = await mount(<Harness options={MODELS} spy={spy} onSelect={onSelect} testId="city" />);
    await type("SKU");
    const options = Array.from(document.body.querySelectorAll(".ant-select-item-option"));
    expect(options).toHaveLength(2);
    expect(options[0]?.querySelector("[data-part='option-description']")?.textContent).toBe("ITEM-100 · 千克");
    expect(options[0]?.textContent).toBe("SKU-100ITEM-100 · 千克");
    await act(async () => {
      options[0]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await settle();
    expect(input().value).toBe("SKU-100");
    expect(spy).toHaveBeenLastCalledWith("SKU-100");
    expect(onSelect).toHaveBeenCalledWith("SKU-100", expect.objectContaining({ value: "SKU-100", description: "ITEM-100 · 千克" }));
  });

  it("没有说明的选项只有一行;缺省过滤也匹配说明", async () => {
    view = await mount(<Harness options={MODELS} testId="city" />);
    await type("item-200");
    expect(optionTexts()).toEqual(["SKU-200ITEM-200 · 吨"]);
    await type("自由");
    expect(document.body.querySelector("[data-part='option-description']")).toBeNull();
    expect(optionTexts()).toEqual(["自由型号"]);
  });
});

describe("FieldAutoComplete — suggest", () => {
  it("debounces typing into one request and lists the results", async () => {
    const suggest = vi.fn<FieldAutoCompleteSuggest>(async (query) => [`${query}路`, `${query}街`]);
    const debounce = 150;
    view = await mount(<Harness suggest={suggest} debounceMs={debounce} testId="city" />);
    // 只冻结 setTimeout:防抖何时到点由用例决定,不受整机负载影响
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await typeNow("南");
    await advance(debounce - 1);
    await typeNow("南京");
    await advance(debounce - 1);
    expect(status()?.textContent).toBe("正在加载");
    expect(suggest).not.toHaveBeenCalled();
    await advance(1);
    vi.useRealTimers();
    await settle();
    expect(suggest).toHaveBeenCalledTimes(1);
    expect(suggest.mock.calls[0]?.[0]).toBe("南京");
    expect(optionTexts()).toEqual(["南京路", "南京街"]);
  });

  it("aborts the previous request and drops its late result", async () => {
    const signals: AbortSignal[] = [];
    let release: (() => void) | null = null;
    const suggest: FieldAutoCompleteSuggest = (query, { signal }) => {
      signals.push(signal);
      if (query === "慢") return new Promise((resolve) => (release = () => resolve(["慢结果"])));
      return Promise.resolve(["快结果"]);
    };
    view = await mount(<Harness suggest={suggest} debounceMs={DEBOUNCE} testId="city" />);
    await type("慢");
    await wait(DEBOUNCE + 20);
    await type("快");
    await wait(DEBOUNCE + 20);
    expect(signals[0]?.aborted).toBe(true);
    await act(async () => release?.());
    await settle();
    expect(optionTexts()).toEqual(["快结果"]);
  });

  it("shows the failed and empty notices in the dropdown (English labels)", async () => {
    const suggest = vi.fn<FieldAutoCompleteSuggest>(async (query) => {
      if (query === "x") throw new Error("down");
      return [];
    });
    view = await mount(<Harness suggest={suggest} debounceMs={DEBOUNCE} locale="en" testId="city" />);
    await type("x");
    await wait(DEBOUNCE + 20);
    expect(status()?.textContent).toBe("Failed to load suggestions");
    await type("y");
    await wait(DEBOUNCE + 20);
    expect(status()?.textContent).toBe("No suggestions");
  });
});

describe("FieldAutoComplete — Escape", () => {
  it("Escape closes the open dropdown through the layer stack", async () => {
    const onOpenChange = vi.fn();
    view = await mount(<FieldAutoComplete options={CITIES} open onOpenChange={onOpenChange} />);
    await settle();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

async function esc(target: EventTarget) {
  await act(async () => {
    // rc-select 的下拉按 keyCode 判定 Esc
    target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", keyCode: 27, which: 27, bubbles: true, cancelable: true } as KeyboardEventInit));
  });
  await settle();
}

async function press(element: Element) {
  await act(async () => {
    for (const name of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
      element.dispatchEvent(new MouseEvent(name, { bubbles: true, cancelable: true }));
    }
  });
  await settle();
}

async function mountForm(node: React.ReactNode) {
  const form = createRef<FormInstance>();
  view = await mount(<Form ref={form}>{node}</Form>);
  return form;
}

describe("FieldAutoComplete — uncontrolled / Form", () => {
  it("without a value prop it keeps its own text", async () => {
    const onChange = vi.fn();
    view = await mount(<FieldAutoComplete options={CITIES} onChange={onChange} testId="city" />);
    await type("杭州");
    expect(input().value).toBe("杭州");
    expect(onChange).toHaveBeenLastCalledWith("杭州");
  });

  it("form.resetFields() clears the visible text (value prop present but undefined)", async () => {
    const form = await mountForm(
      <FormField name="city" label="城市">
        <FieldAutoComplete options={CITIES} testId="city" />
      </FormField>,
    );
    await type("上海");
    expect(form.current?.getFieldValue("city")).toBe("上海");
    await act(async () => form.current?.resetFields());
    await settle();
    expect(input().value).toBe("");
    await type("深圳");
    await act(async () => form.current?.setFieldsValue({ city: undefined }));
    await settle();
    expect(input().value).toBe("");
  });

  it("forwards onBlur so FormField validateTrigger=onBlur validates", async () => {
    await mountForm(
      <FormField name="email" label="邮箱" validateTrigger="onBlur" rules={[{ type: "email", message: "邮箱格式不对" }]}>
        <FieldAutoComplete testId="email" />
      </FormField>,
    );
    await act(async () => input().focus());
    await type("abc");
    await act(async () => input().blur());
    await settle(50);
    expect(view?.host.textContent).toContain("邮箱格式不对");
  });

  it("forwards ref (form.focusField) and an explicit data-test-id", async () => {
    const form = await mountForm(
      <FormField name="city" label="城市">
        <FieldAutoComplete options={CITIES} data-test-id="city-x" />
      </FormField>,
    );
    await act(async () => form.current?.focusField("city"));
    expect(document.activeElement).toBe(input());
    expect(view?.host.querySelector("[data-test-id='city-x']")).not.toBeNull();
  });
});

describe("FieldAutoComplete — popup and Escape layer", () => {
  it("free text with no matching option: the first Esc closes the dialog", async () => {
    const onClose = vi.fn();
    view = await mount(
      <Dialog open onClose={onClose} title="编辑" testId="dlg">
        <FieldAutoComplete options={CITIES} testId="city" />
      </Dialog>,
    );
    const el = document.querySelector<HTMLInputElement>("[data-test-id='city'] input, input");
    if (!el) throw new Error("no input");
    await act(async () => el.focus());
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(el, "无此城市");
    await act(async () => {
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await settle();
    expect(document.querySelectorAll(".ant-select-item-option")).toHaveLength(0);
    await esc(el);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("matching options: the first Esc only closes the dropdown", async () => {
    const onClose = vi.fn();
    const onOpenChange = vi.fn();
    view = await mount(
      <Dialog open onClose={onClose} title="编辑" testId="dlg">
        <FieldAutoComplete options={CITIES} onOpenChange={onOpenChange} testId="city" />
      </Dialog>,
    );
    const el = document.querySelector<HTMLInputElement>("input");
    if (!el) throw new Error("no input");
    await act(async () => el.focus());
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(el, "sh");
    await act(async () => {
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await settle();
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    await esc(el);
    expect(onClose).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    await esc(el);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("picking a suggestion calls onSelect and does not request again", async () => {
    const suggest = vi.fn<FieldAutoCompleteSuggest>(async (query) => [{ value: `${query}路`, codes: ["R1"] }]);
    const onSelect = vi.fn();
    const spy = vi.fn();
    view = await mount(<Harness suggest={suggest} debounceMs={DEBOUNCE} onSelect={onSelect} spy={spy} testId="city" />);
    await type("南京");
    await wait(DEBOUNCE + 20);
    expect(suggest).toHaveBeenCalledTimes(1);
    const option = document.body.querySelector(".ant-select-item-option");
    if (!option) throw new Error("no option");
    await press(option);
    await wait(DEBOUNCE + 20);
    expect(onSelect).toHaveBeenCalledWith("南京路", { value: "南京路", codes: ["R1"] });
    expect(spy).toHaveBeenLastCalledWith("南京路");
    expect(suggest).toHaveBeenCalledTimes(1);
  });

  it("select → edit away → edit back requests again; a stale earlier response is ignored", async () => {
    const pending: Array<{ query: string; resolve: (items: string[]) => void }> = [];
    const suggest = vi.fn<FieldAutoCompleteSuggest>(
      (query) => new Promise((resolve) => pending.push({ query, resolve: (items) => resolve(items) })),
    );
    view = await mount(<Harness suggest={suggest} debounceMs={DEBOUNCE} testId="city" />);
    await type("南京");
    await wait(DEBOUNCE + 20);
    await act(async () => pending[0].resolve(["南京路"]));
    await settle();
    const option = document.body.querySelector(".ant-select-item-option");
    if (!option) throw new Error("no option");
    await press(option);
    await type("南京");
    await wait(DEBOUNCE + 20);
    await type("南京路");
    await wait(DEBOUNCE + 20);
    expect(suggest.mock.calls.map(([query]) => query)).toEqual(["南京", "南京", "南京路"]);
    await act(async () => pending[2].resolve(["南京路步行街"]));
    await act(async () => pending[1].resolve(["南京西路"]));
    await settle();
    expect(optionTexts()).toEqual(["南京路步行街"]);
  });
});

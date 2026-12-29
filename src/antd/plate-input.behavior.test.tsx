// @vitest-environment happy-dom
/**
 * 用户风险(单据表头 / 运单):车牌输入比同列普通输入框宽、表格格子里撑高;粘贴整串「京A12345」省份重复成「京京A12345」;
 * 值不是规范写法(小写、带空格)写进 ERP;历史车牌下拉不出;回车选候选时把表单提交了;错误不经 FormField 显示。
 * 渲染真实 antd Input + 库的锚定浮层,不 mock。
 */
import { Form } from "antd";
import { act, createRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, click, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { plateRule } from "../plate/plate";
import { FieldStack, FieldStackRow } from "../primitives/field-stack";
import { FieldGroup } from "./field-group";
import type { FieldFocusHandle } from "./field-focus-handle";
import { HALF_HEIGHT_CLASS } from "./field-half-height";
import { FormField } from "./form-field";
import { errorNode, TestForm, validate, type FormRef } from "./form-field-test-support";
import { formFieldDefaultSpanOf } from "./form-field-traits";
import { FieldPlate, PlateInput } from "./plate-input";
import { focusedCell, Harness, inputOf, key, mouseClick, optionTexts, panelOpen, provinceOf, valueOf } from "./plate-input-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
beforeEach(() => installReducedMotion());
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

describe("PlateInput", () => {
  it("splits a value into the province cell + the rest; one antd input box (no second wide box)", async () => {
    view = await mount(<Harness initial="京A12345" />);
    expect(provinceOf().textContent).toBe("京");
    expect(inputOf().value).toBe("A12345");
    expect(view.host.querySelectorAll("input")).toHaveLength(1);
    expect(view.host.querySelectorAll(".ant-input-affix-wrapper")).toHaveLength(1);
    expect(inputOf().getAttribute("role")).toBe("combobox");
  });

  it("typing / pasting a full plate including the province picks the province and emits the normalised value", async () => {
    view = await mount(<Harness />);
    expect(provinceOf().textContent).toBe("省");
    await fill(inputOf(), "京a·12345");
    expect(provinceOf().textContent).toBe("京");
    expect(inputOf().value).toBe("A12345");
    expect(valueOf()).toBe("京A12345");
    // 已有省份时再粘一整串:换省份,不重复。
    await fill(inputOf(), "苏B67890");
    expect(valueOf()).toBe("苏B67890");
    expect(provinceOf().textContent).toBe("苏");
    expect(inputOf().value).toBe("B67890");
  });

  it("upper-cases letters as they are typed (same length, spaces kept until blur), shows the normalised text after blur", async () => {
    view = await mount(<Harness initial="浙" />);
    await act(async () => inputOf().focus());
    await fill(inputOf(), "a 12345");
    expect(inputOf().value).toBe("A 12345");
    expect(valueOf()).toBe("浙A12345");
    await act(async () => inputOf().blur());
    expect(inputOf().value).toBe("A12345");
  });

  it("province panel: frequent first, picking sets the value and focuses the input; Backspace in an empty box clears the province", async () => {
    view = await mount(<Harness frequentProvinces={["沪", "浙"]} />);
    await click(provinceOf());
    const panel = byTestId(document.body, "plate-provinces");
    const cells = [...panel.querySelectorAll("[data-part='plate-province-option']")].map((node) => node.textContent);
    expect(cells.slice(0, 2)).toEqual(["沪", "浙"]);
    expect(cells).toHaveLength(31);
    await click(byTestId(document.body, "plate-province-浙"));
    expect(document.querySelector("[data-test-id='plate-provinces']")).toBeNull();
    expect(provinceOf().textContent).toBe("浙");
    expect(valueOf()).toBe("浙");
    expect(document.activeElement).toBe(inputOf());
    await key(inputOf(), "Backspace");
    expect(provinceOf().textContent).toBe("省");
    expect(valueOf()).toBe("");
  });

  it("candidates: listed on focus, filtered while typing; arrows + Enter pick without submitting", async () => {
    const options = ["京A12345", "沪a 12345", "苏E10001", "京A12345"];
    view = await mount(<Harness options={options} />);
    await act(async () => inputOf().focus());
    await settle();
    expect(optionTexts()).toEqual(["京A12345", "沪A12345", "苏E10001"]);
    await fill(inputOf(), "京a1");
    expect(optionTexts()).toEqual(["京A12345"]);
    await key(inputOf(), "ArrowDown");
    expect(inputOf().getAttribute("aria-activedescendant")).toBeTruthy();
    const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    await act(async () => {
      inputOf().dispatchEvent(enter);
    });
    expect(enter.defaultPrevented).toBe(true);
    expect(valueOf()).toBe("京A12345");
    expect(inputOf().value).toBe("A12345");
    expect(document.querySelector("[data-test-id='plate-options']")).toBeNull();
  });

  it("focusing a filled box lists every candidate (not only the current plate) until the user types", async () => {
    view = await mount(<Harness initial="京A12345" options={["京A12345", "苏E10001"]} />);
    await act(async () => inputOf().focus());
    await settle();
    expect(optionTexts()).toEqual(["京A12345", "苏E10001"]);
    await fill(inputOf(), "A1234");
    expect(optionTexts()).toEqual(["京A12345"]);
  });

  it("clicking a candidate picks it", async () => {
    view = await mount(<Harness options={["沪A12345/沪AA123挂"]} />);
    await act(async () => inputOf().focus());
    await settle();
    await click(byTestId(document.body, "plate-option"));
    expect(valueOf()).toBe("沪A12345/沪AA123挂");
    expect(provinceOf().textContent).toBe("沪");
  });

});

describe("PlateInput values and states", () => {
  it("an external value change (driver picked → plate filled) replaces the draft", async () => {
    function External() {
      const [value, setValue] = useState("京A12345");
      return (
        <>
          <PlateInput value={value} onChange={setValue} testId="plate" />
          <button data-test-id="set" onClick={() => setValue("鲁B67890")} />
        </>
      );
    }
    view = await mount(<External />);
    await click(byTestId(view.host, "set"));
    expect(provinceOf().textContent).toBe("鲁");
    expect(inputOf().value).toBe("B67890");
  });

  it("legacy values without a province stay whole in the box", async () => {
    view = await mount(<Harness initial="客户自提" />);
    expect(provinceOf().textContent).toBe("省");
    expect(inputOf().value).toBe("客户自提");
  });

  it("read-only: borderless, province not clickable; disabled: province button disabled", async () => {
    view = await mount(<PlateInput value="浙A12345" readOnly testId="plate" />);
    expect(provinceOf().tagName).toBe("SPAN");
    expect(view.host.querySelector(".ant-input-borderless")).not.toBeNull();
    await view.rerender(<PlateInput value="浙A12345" disabled testId="plate" />);
    expect((provinceOf() as HTMLButtonElement).disabled).toBe(true);
  });

  it("2xs (FieldStack / size) carries the half-height root class like FieldInput", async () => {
    view = await mount(
      <FieldStack aria-label="承运">
        <FieldStackRow label="车牌">
          <PlateInput value="浙A12345" testId="plate" />
        </FieldStackRow>
      </FieldStack>,
    );
    expect(view.host.querySelector(".ant-input-affix-wrapper")?.classList.contains(HALF_HEIGHT_CLASS)).toBe(true);
    const label = view.host.querySelector("label");
    expect(label?.getAttribute("for")).toBe(inputOf().id);
    await view.rerender(<PlateInput value="浙A12345" size="sm" testId="plate" />);
    expect(view.host.querySelector(".ant-input-affix-wrapper")?.classList.contains(HALF_HEIGHT_CLASS)).toBe(false);
  });
});

describe("FieldPlate", () => {
  it("defaults to 1 grid column", () => {
    expect(formFieldDefaultSpanOf(<FieldPlate />)).toBe(1);
    expect(formFieldDefaultSpanOf(<PlateInput />)).toBeUndefined();
  });

  it("FormField: label wiring, value in the form, errors through FormField via plateRule; focus handle", async () => {
    const formRef: FormRef = { current: null };
    const handle = createRef<FieldFocusHandle>();
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="plate" label="车牌" rules={[plateRule()]}>
          <FieldPlate ref={handle} testId="plate" />
        </FormField>
      </TestForm>,
    );
    const label = [...view.host.querySelectorAll("label")].find((node) => node.textContent?.includes("车牌"));
    expect(label?.getAttribute("for")).toBe(inputOf().id);
    await fill(inputOf(), "浙a1234");
    await validate(formRef);
    expect(formRef.current?.getFieldValue("plate")).toBe("浙A1234");
    expect(errorNode(view.host)?.textContent).toContain("车牌格式不正确");
    expect(inputOf().getAttribute("aria-invalid")).toBe("true");
    await fill(inputOf(), "浙A12345");
    await validate(formRef);
    expect(errorNode(view.host)).toBeNull();
    await act(async () => handle.current?.focus());
    expect(document.activeElement).toBe(inputOf());
    expect(handle.current?.nativeElement?.classList.contains("ant-input-affix-wrapper")).toBe(true);
  });

  it("Enter on a candidate inside a form does not submit it", async () => {
    const submitted: unknown[] = [];
    view = await mount(
      <Form onFinish={(values) => submitted.push(values)}>
        <FormField name="plate" label="车牌">
          <FieldPlate options={["浙A12345"]} testId="plate" />
        </FormField>
      </Form>,
    );
    await act(async () => inputOf().focus());
    await key(inputOf(), "ArrowDown");
    await key(inputOf(), "Enter");
    await settle();
    expect(submitted).toEqual([]);
  });
});

describe("PlateInput keyboard, IME and province panel", () => {
  it("IME keys (isComposing, or Safari keyCode 229 after compositionend) never pick a candidate or clear the province", async () => {
    view = await mount(<Harness initial="浙" options={["浙A12345"]} />);
    await act(async () => inputOf().focus());
    await key(inputOf(), "ArrowDown");
    const composingEnter = await key(inputOf(), "Enter", { isComposing: true });
    expect(composingEnter.defaultPrevented).toBe(false);
    const safariEnter = await key(inputOf(), "Enter", { keyCode: 229 });
    expect(safariEnter.defaultPrevented).toBe(false);
    expect(valueOf()).toBe("浙");
    await key(inputOf(), "Backspace", { keyCode: 229 });
    expect(provinceOf().textContent).toBe("浙");
    await act(async () => {
      inputOf().dispatchEvent(new Event("compositionstart", { bubbles: true }));
    });
    await key(inputOf(), "Backspace");
    expect(provinceOf().textContent).toBe("浙");
  });

  it("Alt+ArrowDown opens the panel with focus on the current province; arrows rove, Enter picks and focus returns to the input", async () => {
    view = await mount(<Harness initial="沪" frequentProvinces={["浙", "苏", "沪"]} />);
    await act(async () => inputOf().focus());
    await key(inputOf(), "ArrowDown", { altKey: true });
    expect(panelOpen()).toBe(true);
    expect(provinceOf().getAttribute("aria-haspopup")).toBe("listbox");
    const listbox = document.getElementById(provinceOf().getAttribute("aria-controls") ?? "");
    expect(listbox?.getAttribute("role")).toBe("listbox");
    expect(focusedCell()).toBe("沪");
    const tabbable = [...document.querySelectorAll("[data-part='plate-province-option']")].filter((cell) => cell.getAttribute("tabindex") === "0");
    expect(tabbable.map((cell) => cell.textContent)).toEqual(["沪"]);
    await key(document.activeElement!, "ArrowLeft");
    expect(focusedCell()).toBe("苏");
    await key(document.activeElement!, "Home");
    expect(focusedCell()).toBe("浙");
    await key(document.activeElement!, "End");
    expect(focusedCell()).toBe("琼");
    // 按钮的回车 = click(键盘触发 detail 为 0)。
    await click(document.activeElement!);
    expect(valueOf()).toBe("琼");
    expect(panelOpen()).toBe(false);
    expect(document.activeElement).toBe(inputOf());
  });

  it("Esc closes the panel and returns focus to the input; the province button is reachable by Tab", async () => {
    view = await mount(<Harness />);
    expect(provinceOf().tabIndex).toBe(0);
    await act(async () => provinceOf().focus());
    await click(provinceOf());
    expect(panelOpen()).toBe(true);
    expect(document.activeElement?.getAttribute("data-part")).toBe("plate-province-option");
    await key(document.activeElement!, "Escape");
    expect(panelOpen()).toBe(false);
    expect(document.activeElement).toBe(inputOf());
  });

  it("candidates are hidden (and Enter does not pick) while the province panel is open", async () => {
    view = await mount(<Harness initial="浙" options={["浙A12345"]} />);
    await act(async () => inputOf().focus());
    await settle();
    expect(optionTexts()).toEqual(["浙A12345"]);
    await key(inputOf(), "ArrowDown");
    await mouseClick(provinceOf());
    expect(panelOpen()).toBe(true);
    expect(optionTexts()).toEqual([]);
    expect(inputOf().getAttribute("aria-expanded")).toBe("false");
    const enter = await key(inputOf(), "Enter");
    expect(enter.defaultPrevented).toBe(false);
    expect(valueOf()).toBe("浙");
  });

  it("read-only / disabled never show candidates", async () => {
    view = await mount(<PlateInput value="浙A12345" readOnly options={["浙A12345"]} testId="plate" />);
    await act(async () => inputOf().focus());
    await settle();
    expect(optionTexts()).toEqual([]);
    expect(inputOf().getAttribute("aria-expanded")).toBe("false");
  });

  it("mouse-opened panel closes when focus leaves the input (Tab away)", async () => {
    view = await mount(
      <>
        <Harness />
        <button data-test-id="next">next</button>
      </>,
    );
    await act(async () => inputOf().focus());
    await mouseClick(provinceOf());
    expect(panelOpen()).toBe(true);
    expect(document.activeElement).toBe(inputOf());
    await act(async () => byTestId(view!.host, "next").focus());
    expect(panelOpen()).toBe(false);
  });

  it("FieldGroup size=2xs: later members (the plate) are half height too", async () => {
    view = await mount(
      <FieldGroup size="2xs">
        <PlateInput value="浙A12345" testId="first" />
        <PlateInput value="苏A12345" testId="plate" />
      </FieldGroup>,
    );
    const roots = [...view.host.querySelectorAll(".ant-input-affix-wrapper")];
    expect(roots).toHaveLength(2);
    expect(roots.every((root) => root.classList.contains(HALF_HEIGHT_CLASS))).toBe(true);
    expect(inputOf().getAttribute("autocapitalize")).toBe("characters");
  });
});

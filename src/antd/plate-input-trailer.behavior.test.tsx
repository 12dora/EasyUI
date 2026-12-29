// @vitest-environment happy-dom
/**
 * 用户风险(发货单表头 / 运单):尾字只能靠输入法打;不知道第二块(挂车)车牌怎么输;挂车写进值的形态不对(以 `/` 开头、整对套整对);
 * 粘贴整对拆错段;外部改值时焦点丢失、控件停在浮起态;只读 / 禁用露出编辑入口。渲染真实 antd Input + 库的锚定浮层,不 mock。
 */
import { Form, type FormInstance } from "antd";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, click, fill, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Field } from "../primitives/field";
import { FormField } from "./form-field";
import { FieldPlate, PlateInput } from "./plate-input";
import { focusedCell, Harness, inputOf, key, mouseClick, part, provinceOf, trailerOf, valueOf } from "./plate-input-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
beforeEach(() => installReducedMotion());
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

const focusMain = async () => act(async () => inputOf().focus());

describe("PlateInput suffix picker", () => {
  it("picked from a panel (挂 / 超, no IME), replaces the last character; 「无」 removes it; focus returns to the input", async () => {
    view = await mount(<Harness initial="沪" />);
    await focusMain();
    await fill(inputOf(), "a1234");
    expect(part("suffix")?.textContent).toBe("尾");
    expect(part("suffix")?.getAttribute("aria-label")).toBe("选择尾字");
    await mouseClick(part("suffix")!);
    const cells = [...document.querySelectorAll("[data-part='plate-suffix-option']")].map((node) => node.textContent);
    expect(cells).toEqual(["挂", "超"]);
    await click(part("suffix-超")!);
    expect(valueOf()).toBe("沪A1234超");
    expect(part("suffixes")).toBeNull();
    expect(document.activeElement).toBe(inputOf());
    expect(part("suffix")?.textContent).toBe("超");
    await mouseClick(part("suffix")!);
    await click(part("suffix-挂")!);
    expect(valueOf()).toBe("沪A1234挂");
    await mouseClick(part("suffix")!);
    await click(part("suffix-none")!);
    expect(valueOf()).toBe("沪A1234");
  });

  it("on a full 5-character plate the suffix takes the 5th position (no 8-character plate)", async () => {
    view = await mount(<Harness initial="沪A12345" />);
    await focusMain();
    await mouseClick(part("suffix")!);
    await click(part("suffix-挂")!);
    expect(valueOf()).toBe("沪A1234挂");
  });
});

describe("PlateInput trailer segment", () => {
  it("+挂车 shows only for a complete main plate without a trailer; adds a trailer segment (province = tractor's, 挂 by default) and focuses it", async () => {
    view = await mount(<Harness initial="浙A12" />);
    await focusMain();
    expect(part("add-trailer")).toBeNull();
    await fill(inputOf(), "A12345");
    const add = part("add-trailer")!;
    expect(add.textContent).toBe("+挂车");
    expect(add.getAttribute("title")).toBe("添加挂车车牌");
    expect(add.getAttribute("aria-label")).toBe("添加挂车车牌");
    await mouseClick(add);
    expect(part("add-trailer")).toBeNull();
    expect(document.activeElement).toBe(trailerOf());
    expect(part("trailer-province")?.textContent).toBe("浙");
    expect(part("trailer-kind")?.textContent).toBe("挂");
    // 空挂车不进值。
    expect(valueOf()).toBe("浙A12345");
    await fill(trailerOf(), "hl123");
    expect(valueOf()).toBe("浙A12345/浙HL123挂");
    await mouseClick(part("trailer-kind")!);
    expect(valueOf()).toBe("浙A12345/浙HL123超");
    await mouseClick(part("trailer-kind")!);
    expect(valueOf()).toBe("浙A12345/浙HL123挂");
    await mouseClick(part("trailer-province")!);
    expect(part("trailer-province")?.getAttribute("aria-expanded")).toBe("true");
    expect(provinceOf().getAttribute("aria-expanded")).toBe("false");
    await click(byTestId(document.body, "plate-province-闽"));
    expect(valueOf()).toBe("浙A12345/闽HL123挂");
    expect(provinceOf().textContent).toBe("浙");
    expect(document.activeElement).toBe(trailerOf());
  });

  it("no +挂车 when the main plate itself is a trailer plate (ends with 挂)", async () => {
    view = await mount(<Harness initial="浙B1234挂" />);
    await focusMain();
    expect(part("suffix")?.textContent).toBe("挂");
    expect(part("add-trailer")).toBeNull();
  });

  it("existing pairs open with both segments filled; × and Backspace in an empty trailer box remove the trailer", async () => {
    view = await mount(<Harness initial="闽H12345/闽HL123挂" />);
    expect(document.querySelectorAll("input")).toHaveLength(1);
    await focusMain();
    expect(inputOf().value).toBe("H12345");
    expect(trailerOf().value).toBe("HL123");
    expect(part("trailer-province")?.textContent).toBe("闽");
    expect(part("trailer-remove")?.getAttribute("aria-label")).toBe("删除挂车车牌");
    await mouseClick(part("trailer-remove")!);
    expect(valueOf()).toBe("闽H12345");
    expect(document.activeElement).toBe(inputOf());
    expect(part("add-trailer")).not.toBeNull();
    await mouseClick(part("add-trailer")!);
    await key(trailerOf(), "Backspace");
    expect(part("trailer")).toBeNull();
    expect(document.activeElement).toBe(inputOf());
    expect(valueOf()).toBe("闽H12345");
  });

  it("clearing the main plate while a trailer is open emits no 「/挂车」: the value is empty, the trailer stays in the segment", async () => {
    view = await mount(<Harness initial="闽H12345/闽HL123挂" />);
    await focusMain();
    await fill(inputOf(), "");
    expect(valueOf()).toBe("闽");
    expect(trailerOf().value).toBe("HL123");
    await key(inputOf(), "Backspace");
    expect(valueOf()).toBe("");
    expect(trailerOf().value).toBe("HL123");
    // 主车牌再填上,挂车随之回到值里。
    await fill(inputOf(), "闽H54321");
    expect(valueOf()).toBe("闽H54321/闽HL123挂");
  });
});

describe("PlateInput trailer: paste and keyboard", () => {
  it("pasting a pair (with or without '/') or typing '/' in the main box splits into the trailer segment", async () => {
    view = await mount(<Harness />);
    await focusMain();
    await fill(inputOf(), "浙A12345/闽HL123挂");
    expect(valueOf()).toBe("浙A12345/闽HL123挂");
    expect(inputOf().value).toBe("A12345");
    expect(trailerOf().value).toBe("HL123");
    expect(part("trailer-province")?.textContent).toBe("闽");
    expect(document.activeElement).toBe(trailerOf());
    await view.unmount();
    view = await mount(<Harness />);
    await focusMain();
    await fill(inputOf(), "鲁A123AB 鲁AA45B挂");
    expect(valueOf()).toBe("鲁A123AB/鲁AA45B挂");
    expect(trailerOf().value).toBe("AA45B");
    await view.unmount();
    view = await mount(<Harness initial="浙" />);
    await focusMain();
    await fill(inputOf(), "A12345/");
    expect(inputOf().value).toBe("A12345");
    expect(valueOf()).toBe("浙A12345");
    expect(document.activeElement).toBe(trailerOf());
    expect(part("trailer-province")?.textContent).toBe("浙");
    // 挂车框里粘贴带省份与尾字的整块:省份与尾字各自落格。
    await fill(trailerOf(), "苏hl123超");
    expect(part("trailer-province")?.textContent).toBe("苏");
    expect(trailerOf().value).toBe("HL123");
    expect(valueOf()).toBe("浙A12345/苏HL123超");
  });

  it("pasting a whole pair into the trailer box replaces both segments (no pair inside a pair)", async () => {
    view = await mount(<Harness initial="浙A12345/浙HL123挂" />);
    await focusMain();
    await fill(trailerOf(), "沪A12345/沪B1234挂");
    expect(valueOf()).toBe("沪A12345/沪B1234挂");
    expect(provinceOf().textContent).toBe("沪");
    expect(inputOf().value).toBe("A12345");
    expect(trailerOf().value).toBe("B1234");
    await fill(trailerOf(), "鲁A123AB鲁AA45B挂");
    expect(valueOf()).toBe("鲁A123AB/鲁AA45B挂");
  });

  it("keyboard only: suffix panel opens with focus inside, arrows + Enter pick; Tab stops inside the control keep it in edit mode, leaving collapses it", async () => {
    view = await mount(
      <>
        <Harness initial="沪A1234" />
        <button data-test-id="next">next</button>
      </>,
    );
    await focusMain();
    await act(async () => part("suffix")!.focus());
    await click(part("suffix")!);
    expect(document.activeElement?.getAttribute("data-part")).toBe("plate-suffix-option");
    expect(focusedCell()).toBe("挂");
    await key(document.activeElement!, "End");
    expect(focusedCell()).toBe("超");
    await click(document.activeElement!);
    expect(valueOf()).toBe("沪A1234超");
    expect(document.activeElement).toBe(inputOf());
    // 主车牌以 超 结尾(超限挂车)不提供「+挂车」:换回普通车牌再加。
    await mouseClick(part("suffix")!);
    await click(part("suffix-none")!);
    await fill(inputOf(), "A12345");
    await act(async () => part("add-trailer")!.focus());
    await click(part("add-trailer")!);
    expect(document.activeElement).toBe(trailerOf());
    await act(async () => part("trailer-kind")!.focus());
    await click(part("trailer-kind")!);
    await act(async () => trailerOf().focus());
    await fill(trailerOf(), "HL123");
    expect(valueOf()).toBe("沪A12345/沪HL123超");
    await act(async () => byTestId(document.body, "next").focus());
    expect(part("suffix")).toBeNull();
    expect(part("trailer-remove")).toBeNull();
    expect(document.querySelectorAll("input")).toHaveLength(1);
    expect(inputOf().value).toBe("A12345");
    expect(part("trailer-province")?.textContent).toBe("沪");
    expect(part("trailer")?.textContent).toBe("HL123");
    expect(part("trailer-kind")?.textContent).toBe("超");
  });

});

describe("PlateInput trailer: external changes and states", () => {
  it("an external change while the trailer box has focus: setFieldsValue hands focus to the main input, resetFields leaves a clean display state", async () => {
    let form: FormInstance | null = null;
    function Host() {
      const [instance] = Form.useForm();
      form = instance;
      return (
        <Form form={instance} initialValues={{ plate: "闽H12345/闽HL123挂" }}>
          <FormField name="plate" label="车牌">
            <FieldPlate testId="plate" />
          </FormField>
          <button type="button" data-test-id="next">
            next
          </button>
        </Form>
      );
    }
    view = await mount(<Host />);
    await focusMain();
    await act(async () => trailerOf().focus());
    await act(async () => form!.setFieldsValue({ plate: "浙A12345" }));
    expect(part("trailer")).toBeNull();
    expect(document.activeElement).toBe(inputOf());
    expect(inputOf().value).toBe("A12345");
    await mouseClick(part("add-trailer")!);
    expect(document.activeElement).toBe(trailerOf());
    // resetFields 重挂表单项:控件是新的一份,停在显示态(不留浮起、不留编辑尾部),值回到初值。
    await act(async () => form!.resetFields());
    expect(part("suffix")).toBeNull();
    expect(part("trailer-remove")).toBeNull();
    expect(document.querySelectorAll("input")).toHaveLength(1);
    expect(inputOf().value).toBe("H12345");
    expect(document.querySelector("[data-part='plate-trailer']")?.textContent).toBe("闽HL123挂");
    await focusMain();
    expect(trailerOf().value).toBe("HL123");
    await act(async () => byTestId(document.body, "next").focus());
    expect(part("suffix")).toBeNull();
  });

  it("read-only and disabled show no suffix cell, no +挂车 and no editable trailer controls", async () => {
    for (const state of [{ readOnly: true }, { disabled: true }]) {
      view = await mount(<PlateInput value="闽H12345/闽HL123挂" {...state} testId="plate" />);
      await act(async () => inputOf().focus());
      expect(part("suffix")).toBeNull();
      expect(part("add-trailer")).toBeNull();
      expect(part("trailer-remove")).toBeNull();
      expect(document.querySelectorAll("input")).toHaveLength(1);
      expect(inputOf().value).toBe("H12345");
      expect(document.querySelector("[data-part='plate-trailer']")?.textContent).toBe("闽HL123挂");
      await view.unmount();
      view = await mount(<PlateInput value="浙A12345" {...state} testId="plate" />);
      await act(async () => inputOf().focus());
      expect(part("add-trailer")).toBeNull();
      expect(part("trailer")).toBeNull();
      await view.unmount();
      view = null;
    }
  });
});

describe("PlateInput trailer: unfocused display", () => {
  it("splits tractor and trailer when unfocused for space-separated, concatenated and slash-separated pairs without changing the value", async () => {
    for (const raw of ["苏A12345   苏AB123挂", "苏A12345苏AB123挂", "苏A12345/苏AB123挂"]) {
      view = await mount(<Harness initial={raw} />);
      expect(provinceOf().textContent).toBe("苏");
      expect(inputOf().value).toBe("A12345");
      expect(document.querySelectorAll("input")).toHaveLength(1);
      expect(part("trailer-province")?.textContent).toBe("苏");
      expect(part("trailer")?.textContent).toBe("AB123");
      expect(part("trailer-kind")?.textContent).toBe("挂");
      expect(document.querySelector("[data-part='plate-trailer']")?.textContent).toBe("苏AB123挂");
      expect(part("suffix")).toBeNull();
      expect(part("trailer-remove")).toBeNull();
      expect(valueOf()).toBe(raw);
      await view.unmount();
      view = null;
    }
  });

  it("splits a 超 trailer with a different province when unfocused", async () => {
    const raw = "鲁A12345 冀B6789超";
    view = await mount(<Harness initial={raw} />);
    expect(provinceOf().textContent).toBe("鲁");
    expect(inputOf().value).toBe("A12345");
    expect(document.querySelectorAll("input")).toHaveLength(1);
    expect(part("trailer-province")?.textContent).toBe("冀");
    expect(part("trailer")?.textContent).toBe("B6789");
    expect(part("trailer-kind")?.textContent).toBe("超");
    expect(document.querySelector("[data-part='plate-trailer']")?.textContent).toBe("冀B6789超");
    expect(valueOf()).toBe(raw);
  });

  it("renders a plain plate without a trailer unchanged", async () => {
    view = await mount(<Harness initial="鲁A12345" />);
    expect(provinceOf().textContent).toBe("鲁");
    expect(inputOf().value).toBe("A12345");
    expect(part("trailer")).toBeNull();
    expect(document.querySelector("[data-part='plate-trailer']")).toBeNull();
    expect(valueOf()).toBe("鲁A12345");
  });

  it("leaves the antd Form value unchanged after rendering an unfocused pair", async () => {
    let form: FormInstance | null = null;
    const raw = "苏A12345   苏AB123挂";
    function Host() {
      const [instance] = Form.useForm();
      form = instance;
      return (
        <Form form={instance} initialValues={{ plate: raw }}>
          <FormField name="plate" label="车牌">
            <FieldPlate testId="plate" />
          </FormField>
        </Form>
      );
    }
    view = await mount(<Host />);
    expect(provinceOf().textContent).toBe("苏");
    expect(inputOf().value).toBe("A12345");
    expect(document.querySelector("[data-part='plate-trailer']")?.textContent).toBe("苏AB123挂");
    expect(form!.getFieldValue("plate")).toBe(raw);
  });

  it("unfocused -> focus -> edit trailer -> blur updates the read-only trailer segment", async () => {
    view = await mount(
      <>
        <Harness initial="苏A12345   苏AB123挂" />
        <button type="button" data-test-id="next">
          next
        </button>
      </>,
    );
    expect(inputOf().value).toBe("A12345");
    expect(document.querySelector("[data-part='plate-trailer']")?.textContent).toBe("苏AB123挂");
    await focusMain();
    expect(trailerOf().value).toBe("AB123");
    await act(async () => trailerOf().focus());
    await fill(trailerOf(), "AB199");
    expect(valueOf()).toBe("苏A12345/苏AB199挂");
    await act(async () => byTestId(document.body, "next").focus());
    expect(document.querySelectorAll("input")).toHaveLength(1);
    expect(inputOf().value).toBe("A12345");
    expect(part("trailer-province")?.textContent).toBe("苏");
    expect(part("trailer")?.textContent).toBe("AB199");
    expect(part("trailer-kind")?.textContent).toBe("挂");
    expect(document.querySelector("[data-part='plate-trailer']")?.textContent).toBe("苏AB199挂");
  });

  it("unfocused input with a read-only trailer segment carries the full plate in its accessible name", async () => {
    view = await mount(
      <Field label="车牌">
        <PlateInput value="苏A12345/苏AB123挂" testId="plate" />
      </Field>,
    );
    expect(document.querySelector("[data-part='plate-trailer']")?.textContent).toBe("苏AB123挂");
    expect(inputOf().getAttribute("aria-label")).toBe("车牌 苏A12345/苏AB123挂");
    await focusMain();
    expect(inputOf().hasAttribute("aria-label")).toBe(false);
    await view.unmount();

    view = await mount(<PlateInput value="苏A12345   苏AB123挂" aria-label="发货车牌" testId="plate" />);
    expect(inputOf().getAttribute("aria-label")).toBe("发货车牌 苏A12345苏AB123挂");
    await view.unmount();

    view = await mount(<PlateInput value="苏A12345/苏AB123挂" testId="plate" />);
    expect(inputOf().getAttribute("aria-label")).toBe("苏A12345/苏AB123挂");
  });
});

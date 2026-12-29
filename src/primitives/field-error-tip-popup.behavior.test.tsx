// @vitest-environment happy-dom
/**
 * 用户风险:格内浮层盖住控件自己的下拉;下拉关上后(键盘 Esc / 触屏点选项、再点选择框)错误浮层不回来,触屏用户看不到错误原文。
 */
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { FieldSelect } from "../antd/field-adapter-select";
import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Field, Input } from "./field";
import { Cell, describedText, fieldOf, hover, inputOf, QtyCell, slotOf, tip } from "./field-error-tip-test-support";
import { pointer, pressEscape } from "./hover-card-test-support";
import { SlideOver } from "./slide-over";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LONG = "请填写大于 0 的数量，至多 6 位小数";

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function ProductCell() {
  return (
    <Cell>
      <Field label="产品" labelPlacement="hidden" error="请选择产品" testId="product">
        <FieldSelect options={[{ value: "a", label: "示例产品" }]} />
      </Field>
    </Cell>
  );
}

function selectRoot(): HTMLElement {
  return fieldOf("product").querySelector(".ant-select") as HTMLElement;
}

function comboboxOf(): HTMLInputElement {
  return fieldOf("product").querySelector("input") as HTMLInputElement;
}

async function mousedownSelect() {
  await act(async () => {
    selectRoot().dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  });
  await settle();
}

/** rc-select 的列表按 `which` 认 Esc(27),Enter 按 `key` 开列表:两者都带上。 */
async function key(target: HTMLElement, name: "Enter" | "Escape") {
  const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true });
  const code = name === "Enter" ? 13 : 27;
  Object.defineProperty(event, "which", { value: code });
  Object.defineProperty(event, "keyCode", { value: code });
  await act(async () => {
    target.dispatchEvent(event);
  });
  await settle();
}

const expanded = () => fieldOf("product").querySelector("[aria-expanded='true']") !== null;

/** 触屏点按:pointerdown(touch)→ mousedown → click,都落在 `target` 上。 */
async function tap(target: HTMLElement) {
  await pointer(target, "pointerdown", "touch");
  await act(async () => {
    target.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  });
  await act(async () => target.click());
  await settle();
}

function optionOf(label: string): HTMLElement {
  const option = Array.from(document.body.querySelectorAll<HTMLElement>(".ant-select-item-option")).find((el) => el.textContent === label);
  if (!option) throw new Error(`missing option ${label}`);
  return option;
}

describe("Field errorDisplay — 控件自己的下拉(紧凑区)", () => {
  it("鼠标在选择框上按下(要开下拉)即收起;下拉开着时不浮出", async () => {
    view = await mount(<ProductCell />);
    await hover(slotOf("product"));
    expect(tip("product")).not.toBeNull();
    await pointer(selectRoot(), "pointerdown");
    expect(tip("product")).toBeNull();
    await mousedownSelect();
    expect(expanded()).toBe(true);
    await hover(slotOf("product"));
    expect(tip("product")).toBeNull();
  });

});

describe("Field errorDisplay — 控件自己的下拉 · 触屏(紧凑区)", () => {
  it("触屏:点选择框开下拉(浮层隐着)→ 点 portal 下拉里的选项 → 下拉关上后错误浮层可见", async () => {
    view = await mount(<ProductCell />);
    await tap(selectRoot());
    expect(expanded()).toBe(true);
    expect(tip("product")).toBeNull();
    // 选项在 portal 里:它的 pointerdown / click 经 React 树冒泡到控件槽,不能把浮层切回关。
    expect(slotOf("product").contains(optionOf("示例产品"))).toBe(false);
    await tap(optionOf("示例产品"));
    expect(expanded()).toBe(false);
    expect(tip("product")?.textContent).toBe("请选择产品");
  });

  it("触屏:点两次选择框(开 → 关下拉)后错误浮层可见", async () => {
    view = await mount(<ProductCell />);
    await tap(selectRoot());
    expect(expanded()).toBe(true);
    await tap(selectRoot());
    expect(expanded()).toBe(false);
    expect(tip("product")?.textContent).toBe("请选择产品");
  });

  it("键盘:聚焦浮出 → 打开列表时隐藏 → Esc 关列表后回来,焦点仍在控件", async () => {
    view = await mount(<ProductCell />);
    const combobox = comboboxOf();
    await act(async () => combobox.focus());
    expect(tip("product")).not.toBeNull();
    await key(combobox, "Enter");
    expect(expanded()).toBe(true);
    expect(tip("product")).toBeNull();
    await key(combobox, "Escape");
    expect(expanded()).toBe(false);
    expect(tip("product")?.textContent).toBe("请选择产品");
    expect(document.activeElement).toBe(combobox);
  });

  it("Esc 先收浮层,外面的侧滑不关", async () => {
    let closed = 0;
    view = await mount(
      <SlideOver open onClose={() => (closed += 1)} label="明细" testId="sheet">
        <QtyCell error={LONG} />
      </SlideOver>,
    );
    await settle();
    await act(async () => inputOf().focus());
    expect(tip()).not.toBeNull();
    await pressEscape(inputOf());
    expect(tip()).toBeNull();
    expect(closed).toBe(0);
  });

  it("提示 / 说明也浮出:消息行始终不渲染,报错 / 消错时格子不变高;提示让位给错误", async () => {
    let fail: (error: string | undefined) => void = () => undefined;
    function Harness() {
      const [error, setError] = useState<string | undefined>(undefined);
      fail = setError;
      return <QtyCell hint="低于建议价" description="按最小包装" error={error} />;
    }
    view = await mount(<Harness />);
    expect(fieldOf().querySelector("[data-part='field-messages']")).toBeNull();
    expect(describedText(inputOf())).toContain("低于建议价");
    await hover(slotOf());
    expect(tip()?.textContent).toBe("低于建议价按最小包装");
    await act(async () => fail("必填"));
    expect(fieldOf().querySelector("[data-part='field-messages']")).toBeNull();
    expect(tip()?.textContent).toBe("必填按最小包装");
    expect(describedText(inputOf())).not.toContain("低于建议价");
    expect(describedText(inputOf())).toContain("必填");
    await act(async () => fail(undefined));
    expect(fieldOf().querySelector("[data-part='field-messages']")).toBeNull();
  });

  it("显式 errorDisplay=inline 优先于区域", async () => {
    view = await mount(
      <Cell>
        <Field label="数量" labelPlacement="hidden" errorDisplay="inline" error="必填" testId="qty">
          <Input />
        </Field>
      </Cell>,
    );
    const node = fieldOf().querySelector<HTMLElement>("[data-part='field-error']");
    expect(node?.className).not.toContain("sr-only");
    expect(node?.textContent).toBe("必填");
  });
});


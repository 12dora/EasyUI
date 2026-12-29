// @vitest-environment happy-dom
/**
 * FormFieldGroup:`columns` 等分一行(宿主不再给控件写 w-1/2);成员错误按文档顺序,卸载再挂载也不乱序。
 */
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldInput } from "./field-adapter-input";
import { FormField } from "./form-field";
import { FormFieldGroup } from "./form-field-group";
import { errorNode, TestForm, validate, type FormRef } from "./form-field-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

const classesOf = (element: Element | null) => (element?.getAttribute("class") ?? "").split(/\s+/);
const groupOf = (host: HTMLElement) => host.querySelector<HTMLElement>("[data-part='form-field-group']") as HTMLElement;

function Pair({ columns, compact }: { columns?: 2 | 3 | 4; compact?: boolean }) {
  return (
    <FormFieldGroup label="地区" columns={columns} compact={compact}>
      <FormField name="area">
        <FieldInput testId="area" />
      </FormField>
      <FormField name="street">
        <FieldInput testId="street" />
      </FormField>
    </FormFieldGroup>
  );
}

describe("FormFieldGroup columns", () => {
  it("compact={false} + columns:成员在等分网格里(min-w-0),控件上没有 w-1/2", async () => {
    view = await mount(
      <TestForm formRef={{ current: null }}>
        <Pair columns={2} compact={false} />
      </TestForm>,
    );
    const body = groupOf(view.host).firstElementChild;
    expect(classesOf(body)).toEqual(expect.arrayContaining(["grid", "grid-cols-2", "[&>*]:min-w-0"]));
    expect(body?.innerHTML).not.toContain("w-1/2");
    expect(view.host.querySelector(".ant-space-compact")).toBeNull();
  });

  it("3 / 4 列对应 grid-cols-3 / grid-cols-4", async () => {
    view = await mount(
      <TestForm formRef={{ current: null }}>
        <Pair columns={3} compact={false} />
        <Pair columns={4} compact={false} />
      </TestForm>,
    );
    const bodies = Array.from(view.host.querySelectorAll("[data-part='form-field-group']")).map((group) => group.firstElementChild);
    expect(classesOf(bodies[0] ?? null)).toContain("grid-cols-3");
    expect(classesOf(bodies[1] ?? null)).toContain("grid-cols-4");
  });

  it("compact(缺省)+ columns:仍是 Space.Compact 边框相接,成员 flex-1 等宽", async () => {
    view = await mount(
      <TestForm formRef={{ current: null }}>
        <Pair columns={2} />
      </TestForm>,
    );
    const compact = view.host.querySelector(".ant-space-compact");
    expect(compact).not.toBeNull();
    expect(classesOf(compact)).toEqual(expect.arrayContaining(["[&>*]:flex-1", "[&>*]:basis-0", "[&>*]:min-w-0"]));
  });

  it("不设 columns:保持原样(compact 无等宽类;非 compact 为 flex-wrap)", async () => {
    view = await mount(
      <TestForm formRef={{ current: null }}>
        <Pair />
        <Pair compact={false} />
      </TestForm>,
    );
    const groups = Array.from(view.host.querySelectorAll("[data-part='form-field-group']"));
    expect(classesOf(groups[0]?.firstElementChild ?? null)).not.toContain("[&>*]:flex-1");
    expect(classesOf(groups[1]?.firstElementChild ?? null)).toEqual(expect.arrayContaining(["flex", "flex-wrap"]));
  });
});

describe("FormFieldGroup 错误顺序", () => {
  function Toggle({ compact }: { compact?: boolean }) {
    const [showFirst, setShowFirst] = useState(true);
    return (
      <>
        <button type="button" data-test-id="toggle" onClick={() => setShowFirst((value) => !value)} />
        <FormFieldGroup label="地区" compact={compact}>
          {showFirst ? (
            <FormField name="area" rules={[{ required: true, message: "请选择大区" }]}>
              <FieldInput testId="area" />
            </FormField>
          ) : null}
          <FormField name="street" rules={[{ required: true, message: "请填写地址" }]}>
            <FieldInput testId="street" />
          </FormField>
        </FormFieldGroup>
      </>
    );
  }

  for (const compact of [true, false]) {
    it(`去掉第一个成员再加回(compact=${compact}),两项都为空 → 第一个成员的错误仍在前`, async () => {
      const formRef: FormRef = { current: null };
      view = await mount(
        <TestForm formRef={formRef} name={`order-${compact}`}>
          <Toggle compact={compact} />
        </TestForm>,
      );
      await click(byTestId(view.host, "toggle"));
      await click(byTestId(view.host, "toggle"));
      await validate(formRef);
      const spans = Array.from(errorNode(view.host)?.querySelectorAll("span") ?? []).map((node) => node.textContent);
      expect(spans).toEqual(["请选择大区", "请填写地址"]);
    });
  }
});

describe("FormFieldGroup 错误顺序:读取时按 DOM 排", () => {
  function Reorder() {
    const [reversed, setReversed] = useState(false);
    const items = [
      { name: "area", message: "请选择大区" },
      { name: "street", message: "请填写地址" },
    ];
    const shown = reversed ? [...items].reverse() : items;
    return (
      <>
        <button type="button" data-test-id="reverse" onClick={() => setReversed(true)} />
        <FormFieldGroup label="地区">
          {shown.map((item) => (
            <FormField key={item.name} name={item.name} rules={[{ required: true, message: item.message }]}>
              <FieldInput testId={item.name} />
            </FormField>
          ))}
        </FormFieldGroup>
      </>
    );
  }

  it("成员 keyed 重排而错误没变:错误列表跟着 DOM 顺序重排", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef} name="reorder">
        <Reorder />
      </TestForm>,
    );
    await validate(formRef);
    const texts = () => Array.from(errorNode(view!.host)?.querySelectorAll("span") ?? []).map((node) => node.textContent);
    expect(texts()).toEqual(["请选择大区", "请填写地址"]);
    await click(byTestId(view.host, "reverse"));
    expect(texts()).toEqual(["请填写地址", "请选择大区"]);
  });
});

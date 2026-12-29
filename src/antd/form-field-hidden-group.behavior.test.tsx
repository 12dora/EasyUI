// @vitest-environment happy-dom
/**
 * FormField `hidden`(只登记不渲染)与 FormFieldGroup(一个标签多个控件)+ Dialog initialFocusRef 直接收 Field 句柄。
 */
import type { TextAreaRef } from "antd/es/input/TextArea";
import { act, useRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, click, fill, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Dialog } from "../primitives/dialog";
import { SlideOver } from "../primitives/slide-over";
import { FieldInput, FieldTextArea } from "./field-adapter-input";
import { FieldSelect } from "./field-adapter-select";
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

describe("FormField hidden", () => {
  it("取值进 getFieldsValue / onFinish,不渲染任何 DOM(无包裹、无标签)", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField hidden name="source" initialValue="import" />
        <FormField name="title" label="名称">
          <FieldInput testId="title" />
        </FormField>
      </TestForm>,
    );
    expect(formRef.current?.getFieldsValue()).toEqual({ source: "import", title: undefined });
    expect(view.host.querySelectorAll("[data-part='field']")).toHaveLength(1);
    expect(view.host.querySelector("label")?.textContent).toBe("名称");
    expect(view.host.innerHTML).not.toContain("source");
  });

  it("隐藏字段也参与校验,并能被 setFields 写值", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField hidden name="token" rules={[{ required: true }]} />
      </TestForm>,
    );
    let failed = false;
    await act(async () => {
      await formRef.current?.validateFields().catch(() => {
        failed = true;
      });
    });
    expect(failed).toBe(true);
    await act(async () => formRef.current?.setFieldValue("token", "t1"));
    await act(async () => {
      await formRef.current?.validateFields();
    });
    expect(formRef.current?.getFieldValue("token")).toBe("t1");
  });
});

describe("FormField getValueProps / getValueFromEvent / normalize", () => {
  it("可见字段:getValueFromEvent 写 store、normalize 再加工、getValueProps 决定注入控件的值", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField
          name="code"
          label="编码"
          getValueFromEvent={(event: { target: { value: string } }) => event.target.value.trim()}
          normalize={(value: string) => value.toUpperCase()}
          getValueProps={(value: string | undefined) => ({ value: value ? `#${value}` : "" })}
        >
          <FieldInput testId="code" />
        </FormField>
      </TestForm>,
    );
    await fill(byTestId(view.host, "code") as HTMLInputElement, " ab ");
    expect(formRef.current?.getFieldValue("code")).toBe("AB");
    expect((byTestId(view.host, "code") as HTMLInputElement).value).toBe("#AB");
  });

  it("hidden:getValueProps 收到 store 值(无需子节点),取值照常进 getFieldsValue", async () => {
    const formRef: FormRef = { current: null };
    const seen: unknown[] = [];
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField
          hidden
          name="token"
          initialValue="t0"
          getValueProps={(value: unknown) => {
            seen.push(value);
            return { value };
          }}
          normalize={(value: string) => value}
        />
      </TestForm>,
    );
    await act(async () => formRef.current?.setFieldValue("token", "t1"));
    expect(seen).toContain("t0");
    expect(seen).toContain("t1");
    expect(formRef.current?.getFieldsValue()).toEqual({ token: "t1" });
  });
});

function RegionGroup({ compact }: { compact?: boolean }) {
  return (
    <FormFieldGroup label="地区" help="先选大区" compact={compact} testId="region">
      <FormField name="area" rules={[{ required: true, message: "请选择大区" }]}>
        <FieldSelect options={[{ value: "e", label: "华东" }]} testId="area" />
      </FormField>
      <FormField name="street" rules={[{ required: true, message: "请填写地址" }]}>
        <FieldInput testId="street" />
      </FormField>
    </FormFieldGroup>
  );
}

describe("FormFieldGroup", () => {

  it("一个标签、一个必填星号;成员各自取值;role=group 名字取组标签", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <RegionGroup />
      </TestForm>,
    );
    expect(view.host.querySelectorAll("label")).toHaveLength(1);
    expect(view.host.querySelectorAll("[data-part='field']")).toHaveLength(1);
    expect(view.host.querySelector("label")?.textContent).toContain("*");
    const group = view.host.querySelector("[role='group']");
    if (!(group instanceof HTMLElement)) throw new Error("缺少 group");
    expect(document.getElementById(group.getAttribute("aria-labelledby") ?? "")?.textContent).toContain("地区");
    await act(async () => {
      formRef.current?.setFieldsValue({ street: "路1号" });
    });
    expect(formRef.current?.getFieldValue("street")).toBe("路1号");
    expect(group.classList.contains("min-w-0")).toBe(true);
  });

  it("成员错误显示在整组下面(逐条),出错成员自己 aria-invalid,其余不受影响", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <RegionGroup />
      </TestForm>,
    );
    await fill(byTestId(view.host, "street") as HTMLInputElement, "路1号");
    await validate(formRef);
    const errors = view.host.querySelectorAll("[id$='-error']");
    expect(errors).toHaveLength(1);
    expect(errors[0]?.textContent).toBe("请选择大区");
    const street = byTestId(view.host, "street");
    expect(street.hasAttribute("aria-invalid")).toBe(false);
    // 说明 / 错误的 describedby 在 role=group 上,成员不重复挂。
    expect(view.host.querySelector("[role='group']")?.getAttribute("aria-describedby")?.split(" ")).toContain(errors[0]?.id ?? "");
    expect(street.hasAttribute("aria-describedby")).toBe(false);
    await fill(byTestId(view.host, "street") as HTMLInputElement, "");
    await validate(formRef);
    const both = errorNode(view.host);
    expect(both?.textContent).toBe("请选择大区请填写地址");
    expect(both?.querySelectorAll("span")).toHaveLength(2);
    expect(byTestId(view.host, "street").getAttribute("aria-invalid")).toBe("true");
    await fill(byTestId(view.host, "street") as HTMLInputElement, "x");
    expect(errorNode(view.host)?.textContent).toBe("请选择大区");
  });

  it("compact 缺省套 Space.Compact;compact={false} 改为并排换行", async () => {
    view = await mount(
      <TestForm formRef={{ current: null }}>
        <RegionGroup />
      </TestForm>,
    );
    expect(view.host.querySelector(".ant-space-compact")).not.toBeNull();
    await view.unmount();
    view = await mount(
      <TestForm formRef={{ current: null }}>
        <RegionGroup compact={false} />
      </TestForm>,
    );
    expect(view.host.querySelector(".ant-space-compact")).toBeNull();
  });

  it("点标签聚焦第一个成员;显式 required 优先于成员规则", async () => {
    view = await mount(
      <TestForm formRef={{ current: null }} name="grp">
        <FormFieldGroup label="地区" required={false}>
          <FormField name="area" rules={[{ required: true }]}>
            <FieldInput testId="area" />
          </FormField>
          <FormField name="street">
            <FieldInput testId="street" />
          </FormField>
        </FormFieldGroup>
      </TestForm>,
    );
    expect(view.host.querySelector("label")?.textContent).not.toContain("*");
    expect(view.host.querySelector("label")?.getAttribute("for")).toBe(byTestId(view.host, "area").id);
  });

});

describe("FormFieldGroup · 标签与提示", () => {
  it("第一个成员卸载后,标签 for 顺延给下一个成员", async () => {
    function Conditional() {
      const [showFirst, setShowFirst] = useState(true);
      return (
        <>
          <button type="button" data-test-id="drop" onClick={() => setShowFirst(false)} />
          <FormFieldGroup label="地区">
            {showFirst ? (
              <FormField name="area">
                <FieldInput testId="area" />
              </FormField>
            ) : null}
            <FormField name="street">
              <FieldInput testId="street" />
            </FormField>
          </FormFieldGroup>
        </>
      );
    }
    view = await mount(
      <TestForm formRef={{ current: null }} name="grp2">
        <Conditional />
      </TestForm>,
    );
    expect(view.host.querySelector("label")?.getAttribute("for")).toBe(byTestId(view.host, "area").id);
    await click(byTestId(view.host, "drop"));
    expect(view.host.querySelector("label")?.getAttribute("for")).toBe(byTestId(view.host, "street").id);
  });

  it("说明 / 错误的 describedby 只在 role=group 上,成员不重复;testId 落在 group 元素", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <RegionGroup />
      </TestForm>,
    );
    await validate(formRef);
    const group = byTestId(view.host, "region-group");
    expect(group.getAttribute("role")).toBe("group");
    const error = errorNode(view.host);
    expect(group.getAttribute("aria-describedby")?.split(" ")).toContain(error?.id ?? "");
    expect(byTestId(view.host, "street").getAttribute("aria-describedby")).toBeNull();
    expect(byTestId(view.host, "region").getAttribute("data-part")).toBe("field");
  });

  it("成员的 warningOnly 提示显示为整组的提示行;有错误时让位给错误", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormFieldGroup label="地区" testId="region">
          <FormField name="street" rules={[{ required: true, warningOnly: true, message: "建议填写地址" }]}>
            <FieldInput testId="street" />
          </FormField>
        </FormFieldGroup>
      </TestForm>,
    );
    await validate(formRef);
    expect(view.host.querySelector("[data-part='field-warning']")?.textContent).toBe("建议填写地址");
    expect(errorNode(view.host)).toBeNull();
  });
});

function AreaDialog({ kind }: { kind: "dialog" | "slide" }) {
  const areaRef = useRef<TextAreaRef>(null);
  const body = <FieldTextArea ref={areaRef} aria-label="备注" testId="note" />;
  if (kind === "dialog") {
    return (
      <Dialog open onClose={() => undefined} title="备注" initialFocusRef={areaRef}>
        {body}
      </Dialog>
    );
  }
  return (
    <SlideOver open onClose={() => undefined} label="备注" initialFocusRef={areaRef}>
      {body}
    </SlideOver>
  );
}

describe("initialFocusRef 直接收 Field* 的 ref", () => {
  it.each(["dialog", "slide"] as const)("%s:焦点落在 FieldTextArea 的 textarea 上", async (kind) => {
    view = await mount(<AreaDialog kind={kind} />);
    expect(document.activeElement).toBe(byTestId(document.body, "note"));
    expect(document.activeElement?.tagName).toBe("TEXTAREA");
  });
});

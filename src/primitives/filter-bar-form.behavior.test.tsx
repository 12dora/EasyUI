// @vitest-environment happy-dom
/**
 * 用户风险:查询表单里敲回车没反应(或触发两次查询);「重置」只清了界面没清表单值;收起区的字段一折叠就丢值。
 * 渲染真实 antd Form + FormField(不 mock),钉住 FilterBar `form` 绑定。
 */
import { Form, type FormInstance } from "antd";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FieldInput } from "../antd/field-adapter-input";
import { FormField } from "../antd/form-field";
import { EasyAntdProviderZh } from "../antd/provider-zh";
import { byTestId, click, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FilterBar } from "./filter-bar";
import { CompactLayoutProvider } from "./use-compact-layout";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
beforeEach(() => installReducedMotion());
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

type Values = Record<string, unknown>;

function QueryForm({ onFinish, onReset, formRef, collapsible, children }: { onFinish: (values: Values) => void; onReset?: () => void; formRef: { current: FormInstance | null }; collapsible?: boolean; children?: ReactNode }) {
  const [form] = Form.useForm();
  formRef.current = form;
  return (
    <EasyAntdProviderZh layer={false}>
      <Form form={form} onFinish={onFinish} initialValues={{ keyword: "", owner: "王小明" }}>
        <FilterBar form={form} onReset={onReset} collapsible={collapsible} visibleCount={1} testId="fb">
          <FormField name="keyword" label="关键字" testId="kw">
            <FieldInput />
          </FormField>
          <FormField name="owner" label="负责人" testId="owner">
            <FieldInput />
          </FormField>
          {children}
        </FilterBar>
      </Form>
    </EasyAntdProviderZh>
  );
}

async function pressEnter(target: Element, init: KeyboardEventInit = {}) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...init }));
  });
  await settle(20);
}

function inputOf(host: HTMLElement, testId: string): HTMLInputElement {
  const input = byTestId(host, testId).querySelector("input");
  if (!input) throw new Error(`no input in ${testId}`);
  return input;
}

describe("FilterBar form binding", () => {
  it("Enter in a text field submits once; the hidden (collapsed) field keeps its value", async () => {
    const onFinish = vi.fn();
    const formRef: { current: FormInstance | null } = { current: null };
    view = await mount(<QueryForm onFinish={onFinish} formRef={formRef} collapsible />);
    const keyword = inputOf(view.host, "kw");
    await fill(keyword, "华东");
    await pressEnter(keyword);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0]).toEqual({ keyword: "华东", owner: "王小明" });
    expect(byTestId(view.host, "fb-more").dataset.open).toBe("false");
  });

  it("Enter during IME composition or on a combobox does not submit", async () => {
    const onFinish = vi.fn();
    const formRef: { current: FormInstance | null } = { current: null };
    view = await mount(
      <QueryForm onFinish={onFinish} formRef={formRef}>
        <input role="combobox" aria-label="状态" data-test-id="combo" />
      </QueryForm>,
    );
    await pressEnter(inputOf(view.host, "kw"), { isComposing: true });
    // Safari / iOS WebView:组字确认的回车在 compositionend 之后才发,isComposing=false 但 keyCode 229。
    await pressEnter(inputOf(view.host, "kw"), { isComposing: false, keyCode: 229 } as KeyboardEventInit);
    await pressEnter(byTestId(view.host, "combo"));
    expect(onFinish).not.toHaveBeenCalled();
  });

  it("查询 submits, 重置 restores initial values then calls onReset", async () => {
    const onFinish = vi.fn();
    const onReset = vi.fn();
    const formRef: { current: FormInstance | null } = { current: null };
    view = await mount(<QueryForm onFinish={onFinish} onReset={onReset} formRef={formRef} />);
    expect(byTestId(view.host, "fb-submit").textContent).toBe("查询");
    expect(byTestId(view.host, "fb-reset").getAttribute("type")).toBe("button");
    await fill(inputOf(view.host, "owner"), "张三");
    await click(byTestId(view.host, "fb-submit"));
    await settle(20);
    expect(onFinish).toHaveBeenLastCalledWith({ keyword: "", owner: "张三" });
    await click(byTestId(view.host, "fb-reset"));
    await settle(20);
    expect(formRef.current?.getFieldValue("owner")).toBe("王小明");
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it("compact non-collapsible form bar: the toggle row is bottom-aligned (label above input), 查询 / 重置 stay in that row, Enter still submits", async () => {
    const onFinish = vi.fn();
    const formRef: { current: FormInstance | null } = { current: null };
    view = await mount(
      <CompactLayoutProvider compact>
        <QueryForm onFinish={onFinish} formRef={formRef} />
      </CompactLayoutProvider>,
    );
    const row = view.host.querySelector<HTMLElement>("[data-part='filter-disclosure']")!;
    expect(row.className.split(/\s+/)).toContain("items-end");
    expect(row.className.split(/\s+/)).not.toContain("items-center");
    expect(row.contains(byTestId(view.host, "kw"))).toBe(true);
    expect(row.contains(byTestId(view.host, "fb-submit"))).toBe(true);
    expect(byTestId(view.host, "fb-filters").contains(byTestId(view.host, "owner"))).toBe(true);
    await pressEnter(inputOf(view.host, "kw"));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it("no form → no 查询 / 重置 and Enter is left alone", async () => {
    view = await mount(
      <FilterBar testId="fb">
        <input aria-label="kw" />
      </FilterBar>,
    );
    expect(view.host.querySelector("[data-test-id='fb-submit']")).toBeNull();
    const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    await act(async () => {
      view?.host.querySelector("input")?.dispatchEvent(enter);
    });
    expect(enter.defaultPrevented).toBe(false);
  });
});

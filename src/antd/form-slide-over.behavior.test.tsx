// @vitest-environment happy-dom
/**
 * 用户风险:各宿主自写「滑窗 + 表单 + 底栏」,有的保存失败只弹 toast 不留原因、有的连点两次建两张单、
 * 有的改了一半按 Esc 就丢、重开时还带着上一次的报错。钉住 FormSlideOver:成功提示并关闭;失败原因留在顶部、
 * 改字段即清;指向本表单字段的服务端错误挂到字段上;连点只提交一次;有改动时取消先问;重开时报错清空。
 */
import { Form } from "antd";
import { act, StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { click, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { toast } from "../toast";
import { FieldInput } from "./field-adapter-input";
import { FormField } from "./form-field";
import { FormSlideOver, type FormSlideOverProps } from "./form-slide-over";
import { EasyAntdProviderZh } from "./provider-zh";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Values {
  code: string;
}

let view: MountedView | null = null;

beforeEach(() => {
  installReducedMotion();
  // 单字段的示例表单会触发「改用 FormDialog」的开发期提示(另有专门用例),这里静音。
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

function find(testId: string): HTMLElement | null {
  return document.body.querySelector<HTMLElement>(`[data-test-id='${testId}']`);
}

function node(testId: string): HTMLElement {
  const found = find(testId);
  if (!found) throw new Error(`missing ${testId}`);
  return found;
}

/** 宿主请求层抛出的错误:Error 上带状态码 / 业务码 / 字段(与 `readErrorInfo` 认的形状一致)。 */
function apiError(fields: Record<string, unknown>): Error {
  return Object.assign(new Error("request failed"), fields);
}

const rejectWith = (error: Error) => async () => Promise.reject(error);

type Overrides = Partial<FormSlideOverProps<Values>>;

function Harness(props: Overrides) {
  const [form] = Form.useForm<Values>();
  return (
    <EasyAntdProviderZh layer={false}>
      <FormSlideOver<Values> open onClose={() => undefined} title="新建术语" form={form} initialValues={{ code: "TM-01" }} onSubmit={async () => undefined} testId="fso" closeGuard={{ testId: "guard" }} {...props}>
        <FormField name="code" label="编码" testId="code-field">
          <FieldInput testId="code" />
        </FormField>
      </FormSlideOver>
    </EasyAntdProviderZh>
  );
}

async function submit() {
  await click(node("fso-footer-submit"));
  await settle(20);
}

describe("FormSlideOver", () => {
  it("保存成功:把表单值交给 onSubmit,提示「已保存」并关闭", async () => {
    const onSubmit = vi.fn(async () => undefined);
    const onClose = vi.fn();
    const success = vi.spyOn(toast, "success");
    view = await mount(<Harness onSubmit={onSubmit} onClose={onClose} />);
    expect(node("fso-footer-submit").textContent).toBe("保存");
    await submit();
    expect(onSubmit).toHaveBeenCalledWith({ code: "TM-01" });
    expect(success).toHaveBeenCalledWith("已保存", undefined);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("返回 { message: null, then: 'stay' }:不提示、不关闭", async () => {
    const onClose = vi.fn();
    const success = vi.spyOn(toast, "success");
    view = await mount(<Harness onSubmit={async () => ({ message: null, then: "stay" })} onClose={onClose} />);
    await submit();
    expect(success).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("保存失败:原因放在顶部(缺省兜底文案),面板留着;改字段即清掉", async () => {
    const onClose = vi.fn();
    view = await mount(<Harness onSubmit={rejectWith(new Error("boom"))} onClose={onClose} />);
    await submit();
    expect(node("fso-error").textContent).toContain("保存失败，请稍后重试");
    expect(onClose).not.toHaveBeenCalled();
    await fill(node("code") as HTMLInputElement, "TM-02");
    expect(find("fso-error")).toBeNull();
  });

  it("errorCopy 认出业务码时用宿主文案", async () => {
    view = await mount(<Harness onSubmit={rejectWith(apiError({ status: 409, code: "DUPLICATE" }))} errorCopy={{ fallback: "保存失败", known: { DUPLICATE: "编码已存在，换一个编码后再保存" } }} />);
    await submit();
    expect(node("fso-error").textContent).toContain("编码已存在，换一个编码后再保存");
  });

  it("服务端错误指向本表单字段:挂到字段上,不放顶部", async () => {
    view = await mount(<Harness onSubmit={rejectWith(apiError({ status: 422, field: "code", detail: "编码已存在" }))} />);
    await submit();
    expect(find("fso-error")).toBeNull();
    expect(node("code-field").textContent).toContain("编码已存在");
  });

  it("连点两次只提交一次;保存中底栏转圈、取消保持可聚焦但不可点", async () => {
    let resolve: () => void = () => undefined;
    const onSubmit = vi.fn(() => new Promise<void>((done) => (resolve = done)));
    view = await mount(<Harness onSubmit={onSubmit} />);
    await click(node("fso-footer-submit"));
    await click(node("fso-footer-submit"));
    await settle(20);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(node("fso-footer-cancel").hasAttribute("disabled")).toBe(false);
    expect(node("fso-footer-cancel").getAttribute("aria-disabled")).toBe("true");
    await act(async () => resolve());
  });

  it("有改动时「取消」先问是否放弃;不改直接关", async () => {
    const onClose = vi.fn();
    view = await mount(<Harness onClose={onClose} />);
    await click(node("fso-footer-cancel"));
    expect(onClose).toHaveBeenCalledTimes(1);
    await fill(node("code") as HTMLInputElement, "TM-09");
    await click(node("fso-footer-cancel"));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(node("guard-title").textContent).toBe("放弃未保存的修改？");
    await click(node("guard-leave"));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("关闭后重开:上一次的报错与改动清空,表单回到初始值", async () => {
    const tree = (open: boolean) => <Harness open={open} onSubmit={rejectWith(new Error("boom"))} />;
    view = await mount(tree(true));
    await fill(node("code") as HTMLInputElement, "TM-05");
    await submit();
    expect(find("fso-error")).not.toBeNull();
    await view.rerender(tree(false));
    await settle(20);
    await view.rerender(tree(true));
    expect(find("fso-error")).toBeNull();
    expect((node("code") as HTMLInputElement).value).toBe("TM-01");
  });

  it("StrictMode 开发期双挂载:初始值仍在,提交带上它们(不会空值提交)", async () => {
    const onSubmit = vi.fn(async () => undefined);
    view = await mount(
      <StrictMode>
        <Harness onSubmit={onSubmit} />
      </StrictMode>,
    );
    expect((node("code") as HTMLInputElement).value).toBe("TM-01");
    await submit();
    expect(onSubmit).toHaveBeenCalledWith({ code: "TM-01" });
  });

  it("StrictMode 下关闭再打开:回到当前 initialValues(宿主换了编辑对象也跟上)", async () => {
    const onSubmit = vi.fn(async () => undefined);
    const tree = (open: boolean, code: string) => (
      <StrictMode>
        <Harness open={open} initialValues={{ code }} onSubmit={onSubmit} />
      </StrictMode>
    );
    view = await mount(tree(true, "TM-01"));
    await fill(node("code") as HTMLInputElement, "LS-77");
    await view.rerender(tree(false, "TM-01"));
    await settle(20);
    await view.rerender(tree(true, "TM-02"));
    expect((node("code") as HTMLInputElement).value).toBe("TM-02");
    await submit();
    expect(onSubmit).toHaveBeenCalledWith({ code: "TM-02" });
  });

  it("英文目录:底栏按钮与兜底文案跟随 locale", async () => {
    view = await mount(<Harness locale="en" onSubmit={rejectWith(new Error("boom"))} />);
    expect(node("fso-footer-submit").textContent).toBe("Save");
    expect(node("fso-footer-cancel").textContent).toBe("Cancel");
    await submit();
    expect(node("fso-error").textContent).toContain("Could not save. Try again later.");
  });
});

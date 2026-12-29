// @vitest-environment happy-dom
/**
 * 用户风险:各表单浮层的标题与主按钮动词不一致(新建催款函 / 生成催款函)、「取消」有时描边有时文字、
 * 一个字段的小动作也开整高侧滑窗。钉住:mode 推导标题与主按钮、取消恒为文字按钮且主按钮在最右、
 * FormDialog 是居中紧凑对话框(行为与 FormSlideOver 一致)、侧滑窗只有 1–2 个字段时开发期提示改用 FormDialog。
 */
import { Form } from "antd";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { click, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldInput } from "./field-adapter-input";
import { FormDialog, type FormDialogProps } from "./form-dialog";
import { FormField } from "./form-field";
import { resetFewFieldsHint } from "./form-overlay-hint";
import { FormSlideOver, type FormSlideOverProps } from "./form-slide-over";
import { EasyAntdProviderZh } from "./provider-zh";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Values {
  code: string;
}

let view: MountedView | null = null;

beforeEach(() => {
  installReducedMotion();
  resetFewFieldsHint();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

function node(testId: string): HTMLElement {
  const found = document.body.querySelector<HTMLElement>(`[data-test-id='${testId}']`);
  if (!found) throw new Error(`missing ${testId}`);
  return found;
}

type Overlay = "slide" | "dialog";

type HarnessProps = { overlay: Overlay; extraFields?: number } & Partial<FormSlideOverProps<Values>> & Partial<FormDialogProps<Values>>;

function Harness({ overlay, extraFields = 0, size, ...props }: HarnessProps) {
  const [form] = Form.useForm<Values>();
  const shared = { open: true, onClose: () => undefined, title: "术语", form, initialValues: { code: "TM-01" }, onSubmit: async () => undefined, testId: "fo", closeGuard: { testId: "guard" }, ...props };
  const fields = (
    <>
      <FormField name="code" label="编码">
        <FieldInput testId="code" />
      </FormField>
      {Array.from({ length: extraFields }, (_, index) => (
        <FormField key={index} name={`extra${index}`} label={`扩展${index}`}>
          <FieldInput testId={`extra${index}`} />
        </FormField>
      ))}
    </>
  );
  return (
    <EasyAntdProviderZh layer={false}>
      {overlay === "slide" ? (
        <FormSlideOver<Values> {...shared} size={size as FormSlideOverProps<Values>["size"]}>{fields}</FormSlideOver>
      ) : (
        <FormDialog<Values> {...shared} size={size as FormDialogProps<Values>["size"]}>{fields}</FormDialog>
      )}
    </EasyAntdProviderZh>
  );
}

const OVERLAYS: Overlay[] = ["slide", "dialog"];

describe.each(OVERLAYS)("表单浮层(%s):标题与主按钮", (overlay) => {
  it("create:标题「新建」+ 对象名,主按钮「保存」", async () => {
    view = await mount(<Harness overlay={overlay} mode="create" />);
    expect(node("fo-title").textContent).toBe("新建术语");
    expect(node("fo-footer-submit").textContent).toBe("保存");
  });

  it("edit:标题「编辑」+ 对象名,主按钮「保存」", async () => {
    view = await mount(<Harness overlay={overlay} mode="edit" />);
    expect(node("fo-title").textContent).toBe("编辑术语");
    expect(node("fo-footer-submit").textContent).toBe("保存");
  });

  it("action:动词同时作标题与主按钮;submitLabel 优先", async () => {
    view = await mount(<Harness overlay={overlay} mode="action" title="生成催款函" />);
    expect(node("fo-title").textContent).toBe("生成催款函");
    expect(node("fo-footer-submit").textContent).toBe("生成催款函");
    await view.rerender(<Harness overlay={overlay} mode="action" title="生成催款函" submitLabel="生成" />);
    expect(node("fo-title").textContent).toBe("生成催款函");
    expect(node("fo-footer-submit").textContent).toBe("生成");
  });

  it("不传 mode:标题原样(显式覆盖),主按钮「保存」", async () => {
    view = await mount(<Harness overlay={overlay} title="新增术语" />);
    expect(node("fo-title").textContent).toBe("新增术语");
    expect(node("fo-footer-submit").textContent).toBe("保存");
  });

  it("英文目录:New / Edit 前缀", async () => {
    view = await mount(<Harness overlay={overlay} mode="create" locale="en" title="Term" />);
    expect(node("fo-title").textContent).toBe("New Term");
    await view.rerender(<Harness overlay={overlay} mode="edit" locale="en" title="Term" />);
    expect(node("fo-title").textContent).toBe("Edit Term");
  });
});

describe.each(OVERLAYS)("表单浮层(%s):底栏由库定", (overlay) => {
  it("「取消」是文字按钮(非描边),主按钮是填充色且排在最右", async () => {
    view = await mount(<Harness overlay={overlay} />);
    const cancel = node("fo-footer-cancel");
    const submit = node("fo-footer-submit");
    expect(cancel.className).toContain("bg-transparent");
    expect(cancel.className).not.toContain("border-hairline-strong");
    expect(submit.className).toContain("bg-action");
    expect(cancel.compareDocumentPosition(submit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("保存成功:交出表单值并关闭;有改动时取消先问", async () => {
    const onSubmit = vi.fn(async () => undefined);
    const onClose = vi.fn();
    view = await mount(<Harness overlay={overlay} onSubmit={onSubmit} onClose={onClose} />);
    await fill(node("code") as HTMLInputElement, "TM-02");
    await click(node("fo-footer-cancel"));
    expect(node("guard-title").textContent).toBe("放弃未保存的修改？");
    expect(onClose).not.toHaveBeenCalled();
    await click(node("guard-stay"));
    await click(node("fo-footer-submit"));
    await settle(20);
    expect(onSubmit).toHaveBeenCalledWith({ code: "TM-02" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("FormDialog", () => {
  it("居中紧凑对话框(缺省 sm = 28rem),不是侧滑窗;size=md 放宽", async () => {
    view = await mount(<Harness overlay="dialog" description="所属单据 · HT-001" />);
    const panel = node("fo-panel");
    expect(panel.getAttribute("role")).toBe("dialog");
    expect(panel.className).toContain("max-w-md");
    expect(document.body.querySelector("[data-part='slide-over-body']")).toBeNull();
    expect(panel.textContent).toContain("所属单据 · HT-001");
    await view.rerender(<Harness overlay="dialog" size="md" />);
    expect(node("fo-panel").className).toContain("max-w-xl");
  });

  it("保存失败:原因放表单顶部,面板留着", async () => {
    const onClose = vi.fn();
    view = await mount(<Harness overlay="dialog" onSubmit={async () => Promise.reject(new Error("boom"))} onClose={onClose} />);
    await click(node("fo-footer-submit"));
    await settle(20);
    expect(node("fo-error").textContent).toContain("保存失败，请稍后重试");
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("FormSlideOver 字段少的开发期提示", () => {
  it("只有 1–2 个字段:提示改用 FormDialog,同一标题只报一次", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    view = await mount(<Harness overlay="slide" mode="action" title="生成催款函" />);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain("FormDialog");
    await view.rerender(<Harness overlay="slide" mode="action" title="生成催款函" />);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("3 个及以上字段不提示;FormDialog 不提示", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    view = await mount(<Harness overlay="slide" extraFields={2} />);
    expect(warn).not.toHaveBeenCalled();
    await view.rerender(<Harness overlay="dialog" />);
    expect(warn).not.toHaveBeenCalled();
  });
});

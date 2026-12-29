// @vitest-environment happy-dom
/**
 * 单文件选择字段接进 FormField:accept / maxBytes 校验、拒绝原因走字段错误(裸用就地显示)、尺寸映射、禁用与文案。
 * 真实 antd Form,不 mock。勾选类字段见 field-adapters-check.behavior.test.tsx。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, change, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UiLocaleProvider } from "../ui-locale";
import { FieldFilePicker } from "./field-adapter-file";
import { DisabledForm } from "./field-adapters-check.test-support";
import { FormField } from "./form-field";
import { errorNode, TestForm, validate, type FormRef } from "./form-field-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

/** 当前字段错误文字(没有则 undefined)。 */
function errorText(): string | null | undefined {
  return errorNode(view?.host ?? document.body)?.textContent;
}

function fieldValue(formRef: FormRef): unknown {
  return formRef.current?.getFieldValue("file");
}

function pickFile(input: HTMLInputElement, file: File): Promise<void> {
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  return change(input);
}

function fileInput(testId: string): HTMLInputElement {
  return byTestId(view?.host ?? document.body, `${testId}-input`) as HTMLInputElement;
}

describe("FieldFilePicker", () => {
  it("选合规文件:值是 File,显示文件名与大小,按钮改为重新选择", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="file" label="文件">
          <FieldFilePicker accept=".csv" maxBytes={1024} testId="file" />
        </FormField>
      </TestForm>,
    );
    expect(byTestId(view.host, "file").textContent).toBe("选择文件");
    const file = new File(["a,b"], "rows.csv", { type: "text/csv" });
    await pickFile(fileInput("file"), file);
    expect(fieldValue(formRef)).toBe(file);
    expect(byTestId(view.host, "file-name").textContent).toContain("rows.csv");
    expect(byTestId(view.host, "file").textContent).toBe("重新选择");
  });

  it("标签 for 指向选择按钮;校验失败时按钮带 aria-invalid / aria-required,拒绝原因进字段错误", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="file" label="文件" rules={[{ required: true }]}>
          <FieldFilePicker accept=".csv" testId="file" />
        </FormField>
      </TestForm>,
    );
    const button = byTestId(view.host, "file");
    expect(button.id).not.toBe("");
    expect(view.host.querySelector("label")?.getAttribute("for")).toBe(button.id);
    await validate(formRef);
    expect(button.getAttribute("aria-invalid")).toBe("true");
    expect(button.getAttribute("aria-required")).toBe("true");
    await pickFile(fileInput("file"), new File(["x"], "a.png", { type: "image/png" }));
    expect(errorText()).toBe("不支持该文件类型");
    expect(view.host.querySelector("[data-test-id='file-rejection']")).toBeNull();
  });

  it("移除后焦点回到选择按钮;resetFields 清掉拒绝原因", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="file" label="文件">
          <FieldFilePicker clearable accept=".csv" testId="file" />
        </FormField>
      </TestForm>,
    );
    await pickFile(fileInput("file"), new File(["1"], "ok.csv", { type: "text/csv" }));
    byTestId(view.host, "file-clear").focus();
    await click(byTestId(view.host, "file-clear"));
    expect(document.activeElement).toBe(byTestId(view.host, "file"));
    await pickFile(fileInput("file"), new File(["x"], "a.png", { type: "image/png" }));
    expect(errorText()).toBe("不支持该文件类型");
    await act(async () => formRef.current?.resetFields());
    expect(errorNode(view.host)).toBeNull();
    expect(byTestId(view.host, "file").hasAttribute("aria-invalid")).toBe(false);
  });

  it("超限 / 类型不符 / 空文件:不写进表单,原值保留,原因是字段错误(红框 + aria-describedby),合规后清除", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="file" label="文件">
          <FieldFilePicker accept=".csv" maxBytes={4} testId="file" />
        </FormField>
      </TestForm>,
    );
    const input = fileInput("file");
    await pickFile(input, new File(["12345678"], "big.csv", { type: "text/csv" }));
    expect(fieldValue(formRef)).toBeUndefined();
    const reason = errorNode(view.host);
    expect(reason?.textContent).toBe("文件不能超过 4 B");
    const button = byTestId(view.host, "file");
    expect(button.getAttribute("aria-describedby")?.split(" ")).toContain(reason?.id ?? "");
    expect(button.getAttribute("aria-invalid")).toBe("true");
    expect(button.className).toContain("aria-[invalid=true]:border-[rgb(var(--signal))]");
    await pickFile(input, new File(["x"], "a.png", { type: "image/png" }));
    expect(errorText()).toBe("不支持该文件类型");
    await pickFile(input, new File([], "empty.csv", { type: "text/csv" }));
    expect(errorText()).toBe("不能选择空文件");
    const ok = new File(["1"], "ok.csv", { type: "text/csv" });
    await pickFile(input, ok);
    expect(errorNode(view.host)).toBeNull();
    expect(fieldValue(formRef)).toBe(ok);
    // 已有合规文件时再选不合规的:原值保留,错误出现
    await pickFile(input, new File(["x"], "a.png", { type: "image/png" }));
    expect(fieldValue(formRef)).toBe(ok);
    expect(errorText()).toBe("不支持该文件类型");
  });

});

describe("FieldFilePicker: 拒绝原因的清除与显示", () => {
  it("validateTrigger 为 onBlur / [] 时,下一次合规选择仍清掉拒绝原因", async () => {
    for (const validateTrigger of ["onBlur", []] as const) {
      const formRef: FormRef = { current: null };
      view = await mount(
        <TestForm formRef={formRef} name={`vt-${JSON.stringify(validateTrigger)}`}>
          <FormField name="file" label="文件" validateTrigger={validateTrigger}>
            <FieldFilePicker accept=".csv" testId="file" />
          </FormField>
        </TestForm>,
      );
      await pickFile(fileInput("file"), new File(["x"], "a.png", { type: "image/png" }));
      expect(errorText()).toBe("不支持该文件类型");
      const ok = new File(["1"], "ok.csv", { type: "text/csv" });
      await pickFile(fileInput("file"), ok);
      expect(errorNode(view.host)).toBeNull();
      expect(fieldValue(formRef)).toBe(ok);
      await view.unmount();
      view = null;
    }
  });

  it("拒绝原因按当前语言渲染:切换语言后字段错误随之更新", async () => {
    const tree = (locale: string) => (
      <TestForm formRef={{ current: null }} name="loc">
        <UiLocaleProvider locale={locale}>
          <FormField name="file" label="File">
            <FieldFilePicker accept=".csv" testId="file" />
          </FormField>
        </UiLocaleProvider>
      </TestForm>
    );
    view = await mount(tree("zh-CN"));
    await pickFile(fileInput("file"), new File(["x"], "a.png", { type: "image/png" }));
    expect(errorText()).toBe("不支持该文件类型");
    await view.rerender(tree("en"));
    expect(errorText()).toBe("File type not supported");
  });

  it("别的错误占了位置(重新校验)后,旧的拒绝原因不会被写回来", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef} name="stale">
        <FormField name="file" label="文件" rules={[{ required: true }]}>
          <FieldFilePicker accept=".csv" testId="file" />
        </FormField>
      </TestForm>,
    );
    await pickFile(fileInput("file"), new File(["x"], "a.png", { type: "image/png" }));
    expect(errorText()).toBe("不支持该文件类型");
    await validate(formRef);
    expect(errorText()).toBe("文件为必填项");
    await act(async () => formRef.current?.resetFields());
    await validate(formRef);
    expect(errorText()).toBe("文件为必填项");
  });

  it("裸用(不在 FormField 里):拒绝原因就地显示(role=alert,按钮 aria-invalid),合规选择后清除,不静默", async () => {
    const onChange = vi.fn();
    view = await mount(<FieldFilePicker accept=".csv" onChange={onChange} testId="bare" />);
    await pickFile(fileInput("bare"), new File(["x"], "a.png", { type: "image/png" }));
    const alert = view.host.querySelector<HTMLElement>("[role='alert']");
    expect(alert?.textContent).toBe("不支持该文件类型");
    expect(onChange).not.toHaveBeenCalled();
    const button = byTestId(view.host, "bare");
    expect(button.getAttribute("aria-invalid")).toBe("true");
    expect(button.getAttribute("aria-describedby")?.split(" ")).toContain(alert?.id ?? "");
    const ok = new File(["1"], "ok.csv", { type: "text/csv" });
    await pickFile(fileInput("bare"), ok);
    expect(view.host.querySelector("[role='alert']")).toBeNull();
    expect(button.hasAttribute("aria-invalid")).toBe(false);
    expect(onChange).toHaveBeenCalledWith(ok);
  });

});

describe("FieldFilePicker: 尺寸 / 必填 / 文案", () => {
  it("控件尺寸 sm / md / lg 统一映射到选择与移除两个按钮(sm / control / lg)", async () => {
    const sizes = ["sm", "md", "lg"] as const;
    view = await mount(
      <TestForm formRef={{ current: null }}>
        {sizes.map((size) => (
          <FormField key={size} name={size} label={size} initialValue={new File(["1"], "a.csv")}>
            <FieldFilePicker size={size} clearable testId={size} />
          </FormField>
        ))}
      </TestForm>,
    );
    const marks = (id: string) => ({ pick: byTestId(view!.host, id).className, clear: byTestId(view!.host, `${id}-clear`).className });
    const small = marks("sm");
    const middle = marks("md");
    const large = marks("lg");
    for (const [part, mark] of [["pick", "px-2.5"], ["clear", "px-2.5"]] as const) expect(small[part]).toContain(mark);
    for (const part of ["pick", "clear"] as const) {
      expect(middle[part]).not.toContain("px-2.5");
      expect(middle[part]).not.toContain("px-6");
      expect(large[part]).toContain("px-6");
    }
    // 同一尺寸下两个按钮高度类一致
    const height = (cls: string) => cls.split(" ").filter((c) => /^h-|^min-h-/.test(c)).join(" ");
    expect(height(small.pick)).toBe(height(small.clear));
    expect(height(middle.pick)).toBe(height(middle.clear));
    expect(height(large.pick)).toBe(height(large.clear));
    expect(height(small.pick)).not.toBe(height(large.pick));
  });

  it("必填错误走字段;clearable 移除后值为 null;Form 禁用时按钮禁用", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="file" label="文件" rules={[{ required: true }]}>
          <FieldFilePicker clearable testId="file" />
        </FormField>
      </TestForm>,
    );
    await validate(formRef);
    expect(errorText()).toBe("文件为必填项");
    expect(byTestId(view.host, "file").getAttribute("aria-describedby")?.split(" ")).toContain(errorNode(view.host)?.id ?? "");
    await pickFile(fileInput("file"), new File(["1"], "ok.txt"));
    await click(byTestId(view.host, "file-clear"));
    expect(fieldValue(formRef)).toBeNull();
    await view.unmount();
    view = await mount(
      <DisabledForm>
        <FormField name="file" label="文件">
          <FieldFilePicker testId="file" />
        </FormField>
      </DisabledForm>,
    );
    expect((byTestId(view.host, "file") as HTMLButtonElement).disabled).toBe(true);
  });

  it("英文文案", async () => {
    view = await mount(
      <TestForm formRef={{ current: null }} en>
        <FormField name="file" label="File">
          <FieldFilePicker testId="file" />
        </FormField>
      </TestForm>,
    );
    expect(byTestId(view.host, "file").textContent).toBe("Choose file");
  });
});

// @vitest-environment happy-dom
/**
 * 用户风险(事件推送配置):回调地址输入框旁边挤一个「发送测试」按钮,长地址被裁掉;为了显示短改了真实值;
 * 表单里取到的是事件而不是字符串。核对:未聚焦显示 UrlText(原串在输入框值与 title 里,文字透明不重影),
 * 聚焦切回原串编辑;onChange 收字符串;actions 在控件下方单独一行;真实 antd Form 取值 / 缺省跨度 full;Field 连线。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { Form } from "antd";

import { byTestId, click, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import type { ControlSize } from "../control-size";
import { CONTROL_FONT_CLASS } from "../primitives/control-font";
import { Field } from "../primitives/field";
import { UrlField } from "./field-adapter-url";
import { FormField } from "./form-field";
import { EasyAntdProviderZh } from "./provider-zh";
import { TestForm, type FormRef } from "./form-field-test-support";
import { formFieldDefaultSpanOf } from "./form-field-traits";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const WEBHOOK = "https://app.example.com/api/v1/webhooks/events";
let view: MountedView | null = null;

beforeEach(() => installReducedMotion());
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

const inputOf = (host: ParentNode) => byTestId(host, "url") as HTMLInputElement;

describe("UrlField", () => {
  it("未聚焦:显示态(来源 + 路径叠层、输入框文字透明、title 与值都是原串);聚焦:编辑态显示原串、不带 title", async () => {
    view = await mount(<UrlField value={WEBHOOK} testId="url" />);
    const root = view.host.querySelector("[data-part='url-field']");
    const input = inputOf(view.host);
    expect(root?.getAttribute("data-state")).toBe("display");
    // 不用 type="url":浏览器原生校验会在 antd 表单里静默拦下提交、去掉首尾空白。
    expect(input.type).toBe("text");
    expect(input.inputMode).toBe("url");
    expect(input.value).toBe(WEBHOOK);
    expect(input.title).toBe(WEBHOOK);
    expect(input.style.color).toBe("transparent");
    const overlay = byTestId(view.host, "url-display");
    expect(overlay.getAttribute("aria-hidden")).toBe("true");
    expect(overlay.className).toContain("pointer-events-none");
    expect(overlay.querySelector("[data-url-part='tail']")?.textContent).toBe("/events");
    await act(async () => input.focus());
    expect(root?.getAttribute("data-state")).toBe("edit");
    expect(view.host.querySelector("[data-test-id='url-display']")).toBeNull();
    expect(input.style.color).toBe("");
    expect(input.hasAttribute("title")).toBe(false);
  });

  it("空值没有叠层(占位照显);只读聚焦显示完整原值(键盘用户看得到、可选中),失焦回到显示态", async () => {
    view = await mount(<UrlField value="" placeholder="https://" testId="url" />);
    expect(view.host.querySelector("[data-test-id='url-display']")).toBeNull();
    await view.rerender(<UrlField value={WEBHOOK} readOnly testId="url" />);
    const state = () => view!.host.querySelector("[data-part='url-field']")?.getAttribute("data-state");
    expect(state()).toBe("display");
    await act(async () => inputOf(view!.host).focus());
    expect(state()).toBe("edit");
    await act(async () => inputOf(view!.host).blur());
    expect(state()).toBe("display");
  });

  it("antd 表单里点提交:相对 / 不合法的地址照样到 onFinish(不被浏览器原生校验静默拦下),首尾空白原样保留", async () => {
    const finished: unknown[] = [];
    function SubmitForm() {
      return (
        <EasyAntdProviderZh layer={false}>
          <Form onFinish={(values) => finished.push(values)} initialValues={{ url: " /relative path " }}>
            <FormField name="url" label="地址">
              <UrlField testId="url" />
            </FormField>
            <button type="submit" data-test-id="submit">
              提交
            </button>
          </Form>
        </EasyAntdProviderZh>
      );
    }
    view = await mount(<SubmitForm />);
    await click(byTestId(view.host, "submit"));
    await settle(50);
    expect(finished).toEqual([{ url: " /relative path " }]);
  });

  it("actions 在控件下方单独一行,不与输入框同排", async () => {
    view = await mount(<UrlField value={WEBHOOK} testId="url" actions={<button type="button">发送测试</button>} />);
    const root = view.host.querySelector("[data-part='url-field']");
    const actions = byTestId(view.host, "url-actions");
    expect(root?.className).toContain("flex-col");
    expect(actions.parentElement).toBe(root);
    expect(actions.previousElementSibling?.contains(inputOf(view.host))).toBe(true);
    expect(actions.textContent).toBe("发送测试");
  });

  it("真实 antd Form:取值是字符串;缺省跨度 full;Field 里接上 id / aria", async () => {
    expect(formFieldDefaultSpanOf({ type: UrlField, props: {} })).toBe("full");
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="webhook_url" label="回调地址" initialValue={WEBHOOK}>
          <UrlField testId="url" />
        </FormField>
      </TestForm>,
    );
    const input = inputOf(view.host);
    expect(input.value).toBe(WEBHOOK);
    await act(async () => input.focus());
    await fill(input, "https://app.example.com/x");
    expect(formRef.current?.getFieldValue("webhook_url")).toBe("https://app.example.com/x");
    await view.unmount();
    view = await mount(
      <Field label="事件地址" error="地址必须是 https">
        <UrlField value={WEBHOOK} testId="url" />
      </Field>,
    );
    const wired = inputOf(view.host);
    expect(wired.getAttribute("aria-invalid")).toBe("true");
    expect(view.host.querySelector("label")?.getAttribute("for")).toBe(wired.id);
  });
});

describe("UrlField 显示态叠层与输入框同字号", () => {
  // antd 输入框的字号 / 行高来自 antd 尺寸档(small / middle 14/22,large 16/24,半高 easy-size-2xs 12/14),字体族是 antd 的 fontFamily(= --font-sans)。
  const ANTD_SIZE_CLASS: Record<ControlSize, string | null> = { "2xs": "ant-input-sm", sm: "ant-input-sm", md: null, lg: "ant-input-lg" };
  it("各尺寸档 × 默认 / 禁用 / 只读:叠层取同档控件字号类 + font-sans,输入框是对应的 antd 尺寸档(2xs 带 easy-size-2xs)", async () => {
    for (const size of ["2xs", "sm", "md", "lg"] as ControlSize[]) {
      for (const state of [{}, { disabled: true }, { readOnly: true }]) {
        await view?.unmount();
        view = await mount(<UrlField value={WEBHOOK} size={size} testId="url" {...state} />);
        const overlay = byTestId(view.host, "url-display");
        const classes = overlay.className.split(/\s+/);
        expect(classes, `${size} ${JSON.stringify(state)}`).toEqual(expect.arrayContaining([...CONTROL_FONT_CLASS[size].split(" "), "font-sans"]));
        const input = inputOf(view.host);
        const antdSize = ANTD_SIZE_CLASS[size];
        if (antdSize) expect(input.classList.contains(antdSize)).toBe(true);
        else expect(input.className).not.toMatch(/ant-input-(sm|lg)\b/);
        expect(input.classList.contains("easy-size-2xs")).toBe(size === "2xs");
        // 只读是无边框变体(描边 0):叠层起点同样少 1px;外框是 flex,高度 = 输入框边框盒(行内块的行盒支柱会让中线偏半像素)。
        if (size === "md") expect(classes).toContain("readOnly" in state ? "px-[11px]" : "px-3");
        expect(overlay.parentElement?.className.split(/\s+/)).toEqual(expect.arrayContaining(["relative", "flex", "*:min-w-0"]));
      }
    }
  });
});

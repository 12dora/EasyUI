// @vitest-environment happy-dom
/**
 * 用户风险:富文本放进 Field 后,标签 / 错误连不到编辑区(读屏只念「文本框」),
 * 打开链接栏时链接输入框反而抢走 Field 的 id 与错误态。
 */
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Field } from "../primitives/field";
import { button, contentOf, editorOf, renderEditor } from "./rich-text-test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("RichMarkdownEditor 接入 Field", () => {
  it("编辑区接管 id / aria-labelledby / 错误 / 必填;链接框不抢 Field 连线", async () => {
    view = await mount(
      <Field label="说明" error="请填写说明" required>
        {renderEditor({ value: "Docs" })}
      </Field>,
    );
    await settle();
    const host = view.host;
    const content = contentOf(host);
    const label = host.querySelector("label") as HTMLLabelElement;
    const error = host.querySelector("[id$='-error']") as HTMLElement;

    expect(content.id).not.toBe("");
    expect(label.getAttribute("for")).toBe(content.id);
    expect(content.getAttribute("aria-labelledby")).toBe(label.id);
    expect(content.getAttribute("aria-describedby")).toBe(error.id);
    expect(content.getAttribute("aria-invalid")).toBe("true");
    expect(content.getAttribute("aria-required")).toBe("true");

    await act(async () => {
      editorOf(host).commands.selectAll();
    });
    await click(button(host, "link"));
    const linkInput = host.querySelector("[data-test-id='rte-link-input']") as HTMLInputElement;
    expect(linkInput.id).not.toBe(content.id);
    expect(linkInput.hasAttribute("aria-invalid")).toBe(false);
    expect(label.getAttribute("for")).toBe(content.id);
  });

  it("自带 aria-label 时不再加 aria-labelledby", async () => {
    view = await mount(
      <Field label="说明">
        {renderEditor({ "aria-label": "正文" })}
      </Field>,
    );
    await settle();
    expect(contentOf(view.host).hasAttribute("aria-labelledby")).toBe(false);
  });
});

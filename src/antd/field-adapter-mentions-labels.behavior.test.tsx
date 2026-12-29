// @vitest-environment happy-dom
/**
 * 用户风险:提及输入的占位不随语言、`getMentions` 取不到原文里的提及(含自定义触发字符)。渲染真实 antd Mentions(不 mock)。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldMentions, getMentions } from "./field-adapter-mentions";
import { EasyAntdProviderEn } from "./provider-en";
import { EasyAntdProviderZh } from "./provider-zh";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

describe("FieldMentions 文案", () => {
  it("缺省占位随语言;placeholder / labels 可覆盖", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldMentions testId="zh" />
        <FieldMentions testId="own" placeholder="@ 同事" />
        <FieldMentions testId="custom" labels={{ placeholder: "写点什么" }} />
      </EasyAntdProviderZh>,
    );
    expect((byTestId(view.host, "zh") as HTMLTextAreaElement).placeholder).toBe("请输入");
    expect((byTestId(view.host, "own") as HTMLTextAreaElement).placeholder).toBe("@ 同事");
    expect((byTestId(view.host, "custom") as HTMLTextAreaElement).placeholder).toBe("写点什么");
    await view.rerender(
      <EasyAntdProviderEn layer={false}>
        <FieldMentions testId="en" locale="en" />
      </EasyAntdProviderEn>,
    );
    expect((byTestId(view.host, "en") as HTMLTextAreaElement).placeholder).toBe("Enter text");
  });
});

describe("getMentions", () => {
  it("取出原文里的提及,缺省触发字符 @", () => {
    expect(getMentions("你好 @alice 和 @bob ")).toEqual([
      { prefix: "@", value: "alice" },
      { prefix: "@", value: "bob" },
    ]);
    expect(getMentions("没有提及")).toEqual([]);
  });

  it("自定义触发字符与分隔", () => {
    expect(getMentions("看 #tag1 与 @alice ", { prefix: ["@", "#"] })).toEqual([
      { prefix: "#", value: "tag1" },
      { prefix: "@", value: "alice" },
    ]);
  });
});

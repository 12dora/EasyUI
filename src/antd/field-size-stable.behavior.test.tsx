// @vitest-environment happy-dom
/**
 * 用户风险:响应式场景里给字段控件加上 / 去掉显式 `size`,控件被重新挂载 —— 正在输入的文本框失焦、未受控的内容被重置。
 * 渲染真实 antd Input(不 mock)。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, fill, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldInput } from "./field-adapter-input";
import { EasyAntdProviderZh } from "./provider-zh";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function page(size?: "sm" | "2xs") {
  return (
    <EasyAntdProviderZh layer={false}>
      <FieldInput testId="name" defaultValue="" size={size} />
    </EasyAntdProviderZh>
  );
}

describe("字段控件显式 size 在有 / 无之间切换", () => {
  it("同一个输入框节点:焦点与未受控的文字都保留", async () => {
    view = await mount(page());
    const input = byTestId(view.host, "name") as HTMLInputElement;
    await act(async () => input.focus());
    await fill(input, "ab");
    await view.rerender(page("sm"));
    expect(byTestId(view.host, "name")).toBe(input);
    expect(input.value).toBe("ab");
    expect(document.activeElement).toBe(input);
    await view.rerender(page());
    expect(byTestId(view.host, "name")).toBe(input);
    expect(input.value).toBe("ab");
    expect(document.activeElement).toBe(input);
  });
});

// @vitest-environment happy-dom
/**
 * 用户风险:表格单元格里表头已是标签,格内再显示一遍挤掉宽度;靠 CSS 选择器去藏 Field 的标签行,
 * 遇到 start 版式留出一列空白、无标签的单选组整组被藏、? 按钮变成看不见的焦点。钉住 `labelPlacement="hidden"`:
 * 标签只给读屏、按 top 排布、? / info 在控件右侧看得见;容器经 `FieldLabelPlacementProvider` 覆盖 FormLayout。
 */
import { act, useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Field, Input } from "./field";
import { FieldLabelPlacementProvider } from "./field-context";
import { FormLayout } from "./form-layout";
import { LayerBoundary } from "./layer-boundary";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("Field labelPlacement=hidden", () => {
  it("标签 sr-only 仍关联控件;不出 start 栅格", async () => {
    view = await mount(
      <FormLayout labelPlacement="start">
        <FieldLabelPlacementProvider value="hidden">
          <Field label="数量" required testId="qty">
            <Input />
          </Field>
        </FieldLabelPlacementProvider>
      </FormLayout>,
    );
    const field = byTestId(view.host, "qty");
    expect(field.getAttribute("data-label-placement")).toBe("hidden");
    expect(field.className).not.toContain("grid-cols-[var(--easy-form-label-width");
    const labelRow = field.querySelector("[data-part=field-label]") as HTMLElement;
    expect(labelRow.className).toBe("sr-only");
    const input = field.querySelector("input") as HTMLInputElement;
    expect(field.querySelector("label")?.htmlFor).toBe(input.id);
    expect(input.getAttribute("aria-required")).toBe("true");
  });

  it("help 的 ? 在控件右侧、不在隐藏的标签里", async () => {
    view = await mount(
      <Field label="数量" help="按最小包装" labelPlacement="hidden" testId="qty">
        <Input />
      </Field>,
    );
    const help = byTestId(view.host, "qty-help");
    expect(help.closest(".sr-only")).toBeNull();
    expect(byTestId(view.host, "qty").className).toContain("grid-cols-[minmax(0,1fr)_auto]");
  });

  it("没有标签时只渲染控件,控件不被隐藏", async () => {
    view = await mount(
      <Field labelPlacement="hidden" testId="pick">
        <Input aria-label="选择" />
      </Field>,
    );
    expect(byTestId(view.host, "pick").querySelector(".sr-only")).toBeNull();
  });

  it("Field 自身的 labelPlacement 优先于容器覆盖;覆盖切换不重挂控件", async () => {
    let toggle: () => void = () => undefined;
    function Harness() {
      const [hidden, setHidden] = useState(true);
      toggle = () => setHidden((value) => !value);
      return (
        <FieldLabelPlacementProvider value={hidden ? "hidden" : null}>
          <Field label="名称" testId="name">
            <Input />
          </Field>
          <Field label="备注" labelPlacement="top" testId="note">
            <Input />
          </Field>
        </FieldLabelPlacementProvider>
      );
    }
    view = await mount(<Harness />);
    expect(byTestId(view.host, "note").getAttribute("data-label-placement")).toBeNull();
    const input = byTestId(view.host, "name").querySelector("input");
    await act(async () => toggle());
    expect(byTestId(view.host, "name").getAttribute("data-label-placement")).toBeNull();
    expect(byTestId(view.host, "name").querySelector("input")).toBe(input);
  });
});

describe("FieldLabelPlacementProvider 就近生效", () => {
  it("区内再嵌的 FormLayout 用自己的标签位置", async () => {
    view = await mount(
      <FieldLabelPlacementProvider value="hidden">
        <FormLayout labelPlacement="start">
          <Field label="批次" testId="lot">
            <Input />
          </Field>
        </FormLayout>
      </FieldLabelPlacementProvider>,
    );
    const field = byTestId(view.host, "lot");
    expect(field.getAttribute("data-label-placement")).not.toBe("hidden");
    expect(field.querySelector(".sr-only")).toBeNull();
  });

  it("浮层(LayerBoundary:Dialog / Popover 内置)里不继承覆盖", async () => {
    view = await mount(
      <FieldLabelPlacementProvider value="hidden">
        <LayerBoundary>
          <Field label="备注" testId="memo">
            <Input />
          </Field>
        </LayerBoundary>
      </FieldLabelPlacementProvider>,
    );
    expect(byTestId(view.host, "memo").getAttribute("data-label-placement")).toBeNull();
    expect(byTestId(view.host, "memo").querySelector(".sr-only")).toBeNull();
  });
});

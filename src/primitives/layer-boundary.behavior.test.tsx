// @vitest-environment happy-dom
/**
 * 用户风险:弹窗 / 抽屉 / 浮层在 React 树上仍是触发处的子孙。触发处是 Field 时,浮层里的输入框
 * 拿到同一个 id(重复 DOM id)、被标红、读屏念出外层的错误;触发处在筛选栏里时,整个弹窗缩成 28px。
 * 这里钉住:Portal / Dialog / SlideOver / PopoverSurface 切断 Field 连线,尺寸回到应用级。
 */
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ControlSizeProvider } from "../control-size";
import { EasyUIProvider } from "../easy-ui-provider";
import { byTestId, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { ConfirmAction } from "./confirm-action";
import { Dialog } from "./dialog";
import { Field, Input } from "./field";
import { LayerBoundary } from "./layer-boundary";
import { PopoverSurface } from "./popover-surface";
import { Portal } from "./portal";
import { SlideOver } from "./slide-over";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function inBody(testId: string): HTMLElement {
  return byTestId(document.body, testId);
}

/** 外层 Field(出错、sm)里放一个自己的输入框和一个浮层;浮层里的输入框应与 Field 无关。 */
async function mountInField(layer: (inner: ReactElement) => ReactElement) {
  view = await mount(
    <Field label="客户" error="请选择客户" size="sm">
      <div>
        <Input data-test-id="own" />
        {layer(<Input data-test-id="inner" aria-label="弹层输入" />)}
      </div>
    </Field>,
  );
  await settle();
  const own = inBody("own");
  const inner = inBody("inner");
  expect(document.querySelector("label")?.getAttribute("for")).toBe(own.id);
  expect(inner.hasAttribute("id")).toBe(false);
  expect(inner.hasAttribute("aria-invalid")).toBe(false);
  expect(inner.hasAttribute("aria-describedby")).toBe(false);
  expect(inner.dataset.size).toBe("md");
}

describe("浮层切断 Field 连线与局部尺寸", () => {
  it("Dialog", async () => {
    await mountInField((inner) => <Dialog open onClose={() => undefined} title="新建">{inner}</Dialog>);
  });

  it("SlideOver", async () => {
    await mountInField((inner) => <SlideOver open onClose={() => undefined} title="详情">{inner}</SlideOver>);
  });

  it("Portal(AnchoredPopover / ActionMenu 经它挂载)", async () => {
    await mountInField((inner) => <Portal>{inner}</Portal>);
  });

  it("PopoverSurface(原地渲染的浮层)", async () => {
    await mountInField((inner) => <PopoverSurface>{inner}</PopoverSurface>);
  });

  it("ConfirmAction 的确认输入框用自己的 label", async () => {
    view = await mount(
      <Field label="客户" error="请选择客户">
        <div>
          <Input data-test-id="own" />
          <ConfirmAction
            open
            onClose={() => undefined}
            onConfirm={() => undefined}
            title="删除客户"
            confirmText={{ expected: "删除", label: "输入「删除」确认", mismatchReason: "输入不一致" }}
          />
        </div>
      </Field>,
    );
    await settle();
    const input = document.querySelector("[data-part='confirm-text-input']") as HTMLInputElement;
    const label = document.querySelector("[data-part='confirm-text'] label") as HTMLLabelElement;
    expect(label.getAttribute("for")).toBe(input.id);
    expect(input.id).not.toBe(inBody("own").id);
    expect(input.hasAttribute("aria-invalid")).toBe(false);
  });
});

describe("尺寸回到应用级", () => {
  it("筛选栏(局部 sm)里打开的弹窗回到 md;EasyUIProvider size=lg 时回到 lg", async () => {
    view = await mount(
      <>
        <ControlSizeProvider size="sm">
          <Input data-test-id="bar" aria-label="关键字" />
          <Dialog open onClose={() => undefined} title="A">
            <Input data-test-id="plain" aria-label="a" />
          </Dialog>
        </ControlSizeProvider>
        <EasyUIProvider size="lg">
          <ControlSizeProvider size="sm">
            <Dialog open onClose={() => undefined} title="B">
              <Input data-test-id="app" aria-label="b" />
            </Dialog>
          </ControlSizeProvider>
        </EasyUIProvider>
      </>,
    );
    await settle();
    expect(inBody("bar").dataset.size).toBe("sm");
    expect(inBody("plain").dataset.size).toBe("md");
    expect(inBody("app").dataset.size).toBe("lg");
  });

  it("LayerBoundary 可供宿主自建浮层使用;边界内仍可再设局部尺寸", async () => {
    view = await mount(
      <ControlSizeProvider size="sm">
        <LayerBoundary>
          <Input data-test-id="reset" aria-label="a" />
          <ControlSizeProvider size="lg">
            <Input data-test-id="nested" aria-label="b" />
          </ControlSizeProvider>
        </LayerBoundary>
      </ControlSizeProvider>,
    );
    expect(inBody("reset").dataset.size).toBe("md");
    expect(inBody("nested").dataset.size).toBe("lg");
  });
});

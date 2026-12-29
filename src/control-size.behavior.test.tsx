// @vitest-environment happy-dom
/**
 * User risk: 筛选栏里挂了 sm 却有控件仍按 md 渲染(一行高低不齐),或组件自己的 size 被 Provider 盖掉。
 */
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "./enterprise/behavior-test-utils";
import { CONTROL_SIZE_HEIGHT_CLASS, CONTROL_SIZE_PX, ControlSizeProvider, standardControlSize, useControlSize, useStandardControlSize, type ControlSize } from "./control-size";
import { CONTROL_SIZE_MIN_HEIGHT_CLASS } from "./control-size-tokens";
import { ANTD_CONTROL_SIZE, CONTROL, CONTROL_CLASS, CONTROL_SIZE_CLASS } from "./control-tokens";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function Probe({ size, testId }: { size?: ControlSize; testId: string }) {
  return <span data-test-id={testId}>{useControlSize(size)}</span>;
}

function read(testId: string): string {
  return view!.host.querySelector(`[data-test-id="${testId}"]`)?.textContent ?? "";
}

describe("useControlSize", () => {
  it("属性 → 最近的 Provider → md", async () => {
    view = await mount(
      <>
        <Probe testId="bare" />
        <ControlSizeProvider size="sm">
          <Probe testId="ctx" />
          <Probe testId="prop" size="lg" />
          <ControlSizeProvider size="md">
            <Probe testId="inner" />
          </ControlSizeProvider>
        </ControlSizeProvider>
      </>,
    );
    expect(read("bare")).toBe("md");
    expect(read("ctx")).toBe("sm");
    expect(read("prop")).toBe("lg");
    expect(read("inner")).toBe("md");
  });

  it("尺寸表与 CONTROL 一致", () => {
    expect(CONTROL_SIZE_PX).toEqual({ "2xs": CONTROL.height2XS, sm: CONTROL.heightSM, md: CONTROL.height, lg: CONTROL.heightLG });
    expect(CONTROL_SIZE_HEIGHT_CLASS).toEqual({ "2xs": CONTROL_CLASS.height2XS, sm: CONTROL_CLASS.heightSM, md: CONTROL_CLASS.height, lg: CONTROL_CLASS.heightLG });
    expect(CONTROL_SIZE_PX).toMatchObject({ "2xs": 16, sm: 24, md: 32, lg: 40 });
  });
});

describe("半高档 2xs", () => {
  it("经 Provider 继承到原生支持它的控件;不支持的组件经 useStandardControlSize 按 sm", async () => {
    function StandardProbe({ testId }: { testId: string }) {
      return <span data-test-id={testId}>{useStandardControlSize()}</span>;
    }
    view = await mount(
      <ControlSizeProvider size="2xs">
        <Probe testId="native" />
        <StandardProbe testId="standard" />
        <Probe testId="prop" size="md" />
      </ControlSizeProvider>,
    );
    expect(read("native")).toBe("2xs");
    expect(read("standard")).toBe("sm");
    expect(read("prop")).toBe("md");
  });

  it("standardControlSize 只把 2xs 改成 sm,其余原样", () => {
    expect((["2xs", "sm", "md", "lg"] as const).map(standardControlSize)).toEqual(["sm", "sm", "md", "lg"]);
  });

  it("细指针 16px(h-4)、粗指针回到 sm 的 24px;原生字段文字 micro、无上下内边距;antd 以 small 为底", () => {
    expect(CONTROL_SIZE_HEIGHT_CLASS["2xs"]).toBe("h-4 pointer-coarse:h-6");
    expect(CONTROL_SIZE_MIN_HEIGHT_CLASS["2xs"]).toBe("min-h-4 pointer-coarse:min-h-6");
    const field = CONTROL_SIZE_CLASS["2xs"].field.split(" ");
    expect(field).toEqual(expect.arrayContaining(["h-4", "py-0", "text-micro", "pointer-coarse:h-6", "pointer-coarse:text-body"]));
    expect(CONTROL_SIZE_CLASS["2xs"].textarea).toBe(CONTROL_SIZE_CLASS.sm.textarea);
    expect(ANTD_CONTROL_SIZE["2xs"]).toBe("small");
  });
});

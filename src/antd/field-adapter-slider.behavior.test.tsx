// @vitest-environment happy-dom
/**
 * 用户风险:滑块手柄的读屏提示 / 错误态跟不上 Field 的变化;或每次重渲染都重写手柄属性(列表页筛选每次输入都多一轮布局)。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Field } from "../primitives/field";
import { FieldSlider } from "./field-adapter-slider";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function slider(error: string | undefined, value: number) {
  return (
    <Field label="折扣" error={error}>
      <FieldSlider testId="slider" value={value} />
    </Field>
  );
}

describe("FieldSlider 手柄 aria 同步", () => {
  it("值变化不重写手柄的 aria-describedby / aria-invalid;错误出现 / 消失时跟着改", async () => {
    view = await mount(slider("超出范围", 30));
    const handle = view.host.querySelector("[role='slider']") as HTMLElement;
    expect(handle.getAttribute("aria-invalid")).toBe("true");
    const writes: string[] = [];
    const observer = new MutationObserver((records) => {
      for (const record of records) if (record.attributeName) writes.push(record.attributeName);
    });
    observer.observe(handle, { attributes: true, attributeFilter: ["aria-describedby", "aria-invalid"] });

    await view.rerender(slider("超出范围", 40));
    await settle();
    expect(writes).toEqual([]);

    await view.rerender(slider(undefined, 40));
    await settle();
    observer.disconnect();
    expect(handle.hasAttribute("aria-invalid")).toBe(false);
    expect(handle.getAttribute("aria-describedby") ?? "").not.toContain("-error");
  });
});

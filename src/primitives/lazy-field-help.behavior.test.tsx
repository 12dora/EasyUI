// @vitest-environment happy-dom
/**
 * 用户风险:勾选 / 开关的 ? 晚一拍出现,把行宽推开(版面跳);加载期间读屏读不到说明。
 * 盯:占位与成品同一盒子(size-6 + -m-1.25),说明正文从第一帧起常驻(同一 id),占位不可交互、读屏跳过。
 */
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { LazyFieldHelp } from "./lazy-field-help";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("LazyFieldHelp", () => {
  it("加载前:同盒子的静态 ? 占位 + 常驻说明;加载后换成同盒子的按钮", async () => {
    view = await mount(
      <LazyFieldHelp label="自动续期" descriptionId="renew-help" testId="renew-help-btn">
        到期前 7 天自动续一年
      </LazyFieldHelp>,
    );
    const pending = view.host.querySelector("[data-part='field-help-pending']");
    expect(pending).not.toBeNull();
    const box = pending?.querySelector("[aria-hidden='true']");
    for (const token of ["size-6", "-m-1.25"]) expect(box?.className.split(/\s+/)).toContain(token);
    expect(box?.querySelector("svg[data-icon='help']")).not.toBeNull();
    expect(document.getElementById("renew-help")?.textContent).toBe("到期前 7 天自动续一年");
    expect(view.host.querySelector("button")).toBeNull();

    await act(async () => {
      await import("./field-help");
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const button = view.host.querySelector("[data-test-id='renew-help-btn']");
    expect(button?.tagName).toBe("BUTTON");
    for (const token of ["size-6", "-m-1.25"]) expect(button?.className.split(/\s+/)).toContain(token);
    expect(view.host.querySelector("[data-part='field-help-pending']")).toBeNull();
    expect(document.getElementById("renew-help")?.textContent).toBe("到期前 7 天自动续一年");
  });
});

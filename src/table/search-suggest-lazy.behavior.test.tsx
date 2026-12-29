// @vitest-environment happy-dom
/**
 * 用户风险:建议框改为按需分包后,漏斗刚打开的那一刻若是空白或版面跳动,用户会以为表头坏了;
 * 占位要和真正的输入框同样外观,分包落地后换成可用的建议框。
 * 本文件不用共享的 `show`(它会预先备好模块),才能看到占位那一刻。
 */
import { afterEach, describe, expect, it } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { dropdownProps, fixture } from "./search-suggest-test-utils";

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

describe("建议框按需加载", () => {
  it("分包落地前显示同样大小的只读输入框,落地后换成建议框", async () => {
    const node = (fixture().columnOf("") as { filterDropdown: (props: unknown) => React.ReactNode }).filterDropdown(dropdownProps());
    view = await mount(<>{node}</>);
    const pending = view.host.querySelector("[data-part='search-suggest'][data-state='loading'] input") as HTMLInputElement | null;
    const ready = () => view?.host.querySelector("[data-part='search-suggest']:not([data-state='loading'])");
    expect(pending?.readOnly).toBe(true);
    expect(pending?.placeholder).toBe("客户、型号或单号");
    expect(ready()).toBeNull();
    for (let i = 0; i < 20 && !ready(); i++) await settle(20);
    expect(ready()).not.toBeNull();
    expect(view.host.querySelector("[data-state='loading']")).toBeNull();
  });
});

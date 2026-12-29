// @vitest-environment happy-dom
/**
 * 用户风险:属性分组收起后,里面的校验问题被藏住,用户找不到「为什么保存不了」;
 * 折叠按钮没有 aria-expanded,读屏不知道分组开合。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { InspectorSection } from "./inspector-section";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function body(): HTMLElement | null {
  return view?.host.querySelector<HTMLElement>("[data-test-id='section-body']") ?? null;
}

describe("InspectorSection", () => {
  it("不可折叠时是小标题,正文常显", async () => {
    view = await mount(
      <InspectorSection title="基本" testId="section">
        <p>名称</p>
      </InspectorSection>,
    );
    expect(view.host.querySelector("h3")?.textContent).toBe("基本");
    expect(view.host.querySelector("h3")?.className).toContain("text-caption");
    expect(view.host.querySelector("button")).toBeNull();
    expect(body()?.textContent).toBe("名称");
  });

  it("可折叠:按钮切换开合并同步 aria-expanded / aria-controls(收起时面板容器也常驻)", async () => {
    view = await mount(
      <MotionPolicy level="none">
        <InspectorSection title="高级" collapsible defaultOpen={false} testId="section">
          <p>默认值</p>
        </InspectorSection>
      </MotionPolicy>,
    );
    const toggle = byTestId(view.host, "section-toggle");
    const controlsId = toggle.getAttribute("aria-controls")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.getElementById(controlsId)).not.toBeNull();
    expect(body()).toBeNull();
    await click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(document.getElementById(controlsId)?.contains(body())).toBe(true);
    await click(toggle);
    expect(body()).toBeNull();
  });

  it("forceOpen:有问题时强制展开且点不收起;问题消失后回到用户选的状态", async () => {
    const render = (forceOpen: boolean) => (
      <MotionPolicy level="none">
        <InspectorSection title="规则" collapsible defaultOpen={false} forceOpen={forceOpen} testId="section">
          <p>必填</p>
        </InspectorSection>
      </MotionPolicy>
    );
    view = await mount(render(true));
    const toggle = byTestId(view.host, "section-toggle");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(body()?.textContent).toBe("必填");
    await click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(body()).not.toBeNull();
    await view.rerender(render(false));
    expect(body()).toBeNull();
  });
});

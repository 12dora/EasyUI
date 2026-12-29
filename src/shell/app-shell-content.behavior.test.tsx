// @vitest-environment happy-dom
/**
 * 用户风险:宿主为了路由切换淡入给内容区写 `key={pathname}`(整页重挂,滚动 / 状态全丢,门禁也禁止)。
 * AppShell `contentTransition="fade"` 在不重挂的前提下淡入一次;默认不加;首屏不播;级别 none 不播。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy, MOTION_PRESETS } from "../motion-policy";
import { ShellContent, type AppShellContentTransition } from "./app-shell-content";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
beforeEach(() => installReducedMotion(false));
afterEach(async () => {
  await view?.unmount();
  view = null;
  installReducedMotion(false);
});

function content(path: string, transition: AppShellContentTransition = "fade") {
  return (
    <ShellContent transition={transition} transitionKey={path} testId="app-shell-content">
      <p data-test-id="page">{path}</p>
    </ShellContent>
  );
}

function wrapper(): HTMLElement {
  return byTestId(view!.host, "app-shell-content");
}

const BASE_CLASS = "min-w-0 flex-1 has-[[data-shell-fill]]:flex has-[[data-shell-fill]]:min-h-0 has-[[data-shell-fill]]:flex-col has-[[data-shell-fill]]:overflow-y-clip";

describe("AppShell contentTransition", () => {
  it("fade:首屏不播;pathKey 变化时同一节点淡入一次(navigation 档),动画结束摘类", async () => {
    view = await mount(content("/a"));
    const node = wrapper();
    expect(node.className).toBe(BASE_CLASS);
    await view.rerender(content("/b"));
    expect(wrapper()).toBe(node);
    expect(node.className).toContain("easy-motion-fade");
    expect(node.getAttribute("data-route-transition")).toBe("fade");
    expect(node.style.getPropertyValue("--easy-motion-duration")).toBe(`${MOTION_PRESETS.default.navigation.duration}s`);

    // 页面里冒泡上来的动画结束不算。
    await act(async () => {
      byTestId(view!.host, "page").dispatchEvent(new Event("animationend", { bubbles: true }));
    });
    expect(node.className).toContain("easy-motion-fade");
    await act(async () => {
      node.dispatchEvent(new Event("animationend", { bubbles: true }));
    });
    expect(node.className).toBe(BASE_CLASS);
  });

  it("默认 none 与级别 none 都不播", async () => {
    view = await mount(content("/a", "none"));
    await view.rerender(content("/b", "none"));
    expect(wrapper().className).toBe(BASE_CLASS);
    await view.unmount();

    view = await mount(<MotionPolicy level="none">{content("/a")}</MotionPolicy>);
    await view.rerender(<MotionPolicy level="none">{content("/b")}</MotionPolicy>);
    expect(wrapper().className).toBe(BASE_CLASS);
  });
});

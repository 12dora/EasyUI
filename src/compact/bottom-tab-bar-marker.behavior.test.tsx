// @vitest-environment happy-dom
/**
 * BottomTabBar 的视口底栏标记(<html data-easy-bottom-nav>)。
 * 用户风险:桌面宽下隐藏的底栏、页面里嵌的预览底栏把所有悬浮按钮抬高 57px。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { BottomTabBar, type BottomTabItem } from "./index";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ITEMS: readonly BottomTabItem[] = [{ key: "home", href: "/m", label: "首页" }];
const MARKER = "data-easy-bottom-nav";

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

function stubNavRect(rect: { top: number; bottom: number; width: number; height: number }): void {
  const original = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    if (this.getAttribute("data-part") !== "bottom-tab-bar") return original.call(this);
    return { x: 0, y: rect.top, left: 0, right: rect.width, ...rect, toJSON: () => ({}) } as DOMRect;
  });
}

describe("BottomTabBar 视口底栏标记", () => {
  it("可见且贴视口底:设标记;卸载后清除", async () => {
    const h = window.innerHeight;
    stubNavRect({ top: h - 57, bottom: h, width: 400, height: 57 });
    view = await mount(<BottomTabBar items={ITEMS} activeKey="home" testId="tabs" />);
    expect(document.documentElement.hasAttribute(MARKER)).toBe(true);
    await view.unmount();
    view = null;
    expect(document.documentElement.hasAttribute(MARKER)).toBe(false);
  });

  it("隐藏(尺寸为 0,如 md:hidden)不设标记", async () => {
    stubNavRect({ top: 0, bottom: 0, width: 0, height: 0 });
    view = await mount(<BottomTabBar items={ITEMS} activeKey="home" testId="tabs" />);
    expect(document.documentElement.hasAttribute(MARKER)).toBe(false);
  });

  it("嵌在页面中部的预览底栏不设标记", async () => {
    stubNavRect({ top: 200, bottom: 257, width: 400, height: 57 });
    view = await mount(<BottomTabBar items={ITEMS} activeKey="home" testId="tabs" />);
    expect(document.documentElement.hasAttribute(MARKER)).toBe(false);
  });

  it("格高取共享令牌 --easy-bottom-nav-cell", async () => {
    view = await mount(<BottomTabBar items={ITEMS} activeKey="home" testId="tabs" />);
    expect(document.querySelector('[data-test-id="tabs-home"]')!.className).toContain("h-(--easy-bottom-nav-cell)");
  });
});

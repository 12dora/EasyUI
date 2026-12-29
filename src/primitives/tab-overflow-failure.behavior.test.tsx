// @vitest-environment happy-dom
/**
 * 用户风险:「+N」菜单代码加载失败(部署后旧分包 404 / 断网)后,触发器永远是 aria-disabled 的占位,
 * 被收起的页签无法再到达,也没有任何提示。失败后触发器要变成可点的重试入口,并带失败说明。
 */
import { act, useState, type ComponentType } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import type { TabDefinition } from "./tabs";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// 菜单分包:`menu.fail` 为真时 import 的结果读取即失败(模拟 chunk 404),否则给真实菜单按钮。
const menu = vi.hoisted(() => ({ fail: true }));
vi.mock("./tab-overflow-menu", async () => {
  const actual = await vi.importActual<typeof import("./tab-overflow-menu")>("./tab-overflow-menu");
  return {
    get TabOverflowMenuButton() {
      if (menu.fail) throw new Error("chunk 404");
      return actual.TabOverflowMenuButton;
    },
  };
});

const TAB_WIDTH = 80;
const FRAME_WIDTH = 300;
const NAMES = ["offsetWidth", "clientWidth"] as const;
const originals = new Map(NAMES.map((name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)]));
const originalObserver = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");

class FakeResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const TABS: readonly TabDefinition[] = ["a", "b", "c", "d", "e"].map((key) => ({ key, label: `Tab ${key}` }));

/** 每个用例一份全新的 TabList 模块:lazyPart 的失败 / 重试计数不跨用例。 */
async function loadStrip(): Promise<ComponentType<{ locale?: "en" | "zh-CN" }>> {
  vi.resetModules();
  // 先把模拟模块(含真实菜单按钮的转换)备好,用例里的等待只覆盖 lazyPart 自身
  await import("./tab-overflow-menu");
  const { TabList } = await import("./tabs");
  return function Strip({ locale }: { locale?: "en" | "zh-CN" }) {
    const [active, setActive] = useState("a");
    return <TabList idBase="x" aria-label="Sections" tabs={TABS} activeKey={active} onSelect={setActive} overflow="menu" locale={locale} testId="strip" />;
  };
}

let view: MountedView | null = null;

beforeEach(() => {
  menu.fail = true;
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get(this: HTMLElement) { return this.getAttribute("role") === "tab" ? TAB_WIDTH : 0; } });
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get(this: HTMLElement) { return this.getAttribute("data-part") === "tab-list-frame" ? FRAME_WIDTH : 0; } });
  Object.defineProperty(globalThis, "ResizeObserver", { configurable: true, writable: true, value: FakeResizeObserver });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
  for (const [name, descriptor] of originals) {
    if (descriptor) Object.defineProperty(HTMLElement.prototype, name, descriptor);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
  }
  if (originalObserver) Object.defineProperty(globalThis, "ResizeObserver", originalObserver);
});

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
}

const failed = (host: HTMLElement) => host.querySelector<HTMLButtonElement>("[data-part='tab-overflow-failed']");

describe("TabList overflow=menu · 菜单加载失败", () => {
  it("失败后触发器是可点的重试入口(非 aria-disabled),读屏名与 title 取自页签条文案目录", async () => {
    const Strip = await loadStrip();
    view = await mount(<Strip />);
    await settle();
    const trigger = failed(view.host);
    expect(trigger).not.toBeNull();
    expect(view.host.querySelector("[data-part='tab-overflow-placeholder']")).toBeNull();
    expect(trigger!.getAttribute("aria-disabled")).toBeNull();
    expect(trigger!.getAttribute("title")).toBe("更多页签（2）加载失败，点击重试");
    expect(trigger!.querySelector(".sr-only")?.textContent).toBe("更多页签（2）加载失败，点击重试");
    expect(trigger!.textContent).toContain("+2");
  });

  it("英文界面用英文失败说明", async () => {
    const Strip = await loadStrip();
    view = await mount(<Strip locale="en" />);
    await settle();
    expect(failed(view.host)?.getAttribute("title")).toBe("More tabs (2) failed to load. Select to retry");
  });

  it("点击重试:仍失败则回到失败态(不卡在占位)", async () => {
    const Strip = await loadStrip();
    view = await mount(<Strip />);
    await settle();
    await act(async () => failed(view!.host)!.click());
    await settle();
    expect(failed(view.host)).not.toBeNull();
    expect(view.host.querySelector("[data-part='tab-overflow-placeholder']")).toBeNull();
  });

  it("点击重试且这次加载成功:换成真实菜单触发器,失败入口消失;从触发器发起的重试把焦点交给它", async () => {
    const Strip = await loadStrip();
    view = await mount(<Strip />);
    await settle();
    expect(view.host.querySelector("[data-test-id='strip-more']")).toBeNull();
    menu.fail = false;
    const retry = failed(view.host)!;
    retry.focus();
    await act(async () => retry.click());
    await settle();
    const real = view.host.querySelector<HTMLElement>("[data-test-id='strip-more']");
    expect(real).not.toBeNull();
    expect(failed(view.host)).toBeNull();
    expect(view.host.querySelector("[data-part='tab-overflow-placeholder']")).toBeNull();
    expect(document.activeElement).toBe(real);
  });

  it("重试仍失败时焦点留在新的失败入口上", async () => {
    const Strip = await loadStrip();
    view = await mount(<Strip />);
    await settle();
    const retry = failed(view.host)!;
    retry.focus();
    await act(async () => retry.click());
    await settle();
    const next = failed(view.host);
    expect(next).not.toBeNull();
    expect(document.activeElement).toBe(next);
  });
});

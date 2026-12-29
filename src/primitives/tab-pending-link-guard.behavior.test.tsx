// @vitest-environment happy-dom
/**
 * 用户风险:有未保存改动时点了另一个链接页签,选「留下」后页签条仍停在点过的页签上(地址与内容没变);
 * 或者别处在途的询问(后退、程序化的保存并离开)被当成这次点击的结果 —— 键盘切换不再立即响应、
 * Ctrl 点击(新开标签页)在本页先画成选中;嵌套的两个守卫一个「离开」一个「留下」时页签被先画过去。
 * 页签只认站内链接守卫对「这一次点击」的总结果。
 */
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { installTabPendingHarness, TABS } from "./tab-pending.test-harness";
import { TabList, TabPanel, tabTriggerId, type TabDefinition } from "./tabs";
import { UnsavedChangesProvider, useLeaveConfirmation, useUnsavedChanges } from "./unsaved-changes";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

installTabPendingHarness();

let view: MountedView | null = null;
const LINK_TABS: readonly TabDefinition[] = TABS.map((tab) => ({ ...tab, href: `/app/${tab.key}` }));
const stopNative = (event: Event) => event.preventDefault();

beforeEach(() => {
  vi.useRealTimers();
  installReducedMotion(true);
  window.history.replaceState(null, "", "/app/a");
  document.addEventListener("click", stopNative);
});

afterEach(async () => {
  document.removeEventListener("click", stopNative);
  await view?.unmount();
  view = null;
});

const selectedOf = (testId: string) => byTestId(view!.host, testId).getAttribute("aria-selected");
const buttonOf = (testId: string) => byTestId(document.body, testId);

/** 浏览器里的真实点击:可取消(守卫的 `preventDefault()` 才生效),可带修饰键。 */
function realClick(element: Element, init: MouseEventInit = {}) {
  return act(async () => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init }));
  });
}

/** 登记一个脏来源的页签条 + 面板;宿主一直不提交(看先行选中)。 */
function DirtyStrip({ tabs = LINK_TABS, children }: { tabs?: readonly TabDefinition[]; children?: ReactNode }) {
  useUnsavedChanges(true);
  return (
    <>
      <TabList idBase="lg" aria-label="视图" tabs={tabs} activeKey="a" onSelect={() => undefined} />
      <TabPanel idBase="lg" activeKey="a" testId="panel">
        <p>内容 a</p>
      </TabPanel>
      {children}
    </>
  );
}

/** 拿到 Provider 的 `confirmLeave`,模拟与页签无关的在途询问(后退、程序化的保存并离开)。 */
let confirmLeave: () => Promise<boolean> = () => Promise.resolve(true);
function Gate() {
  confirmLeave = useLeaveConfirmation().confirmLeave;
  return null;
}

describe("站内链接守卫截下的链接页签点击", () => {
  it("「留下」页签与面板都不变、不跳转;「离开」随即选中并经宿主路由跳转", async () => {
    const navigate = vi.fn();
    view = await mount(
      <UnsavedChangesProvider testId="leave" historyGuard={false} navigate={navigate}>
        <DirtyStrip />
      </UnsavedChangesProvider>,
    );
    await realClick(byTestId(view.host, "tab-b"));
    expect(selectedOf("tab-a")).toBe("true");
    await click(buttonOf("leave-stay"));
    expect(selectedOf("tab-a")).toBe("true");
    expect(byTestId(view.host, "panel").hasAttribute("aria-busy")).toBe(false);
    expect(navigate).not.toHaveBeenCalled();

    await realClick(byTestId(view.host, "tab-b"));
    await click(buttonOf("leave-leave"));
    expect(selectedOf("tab-b")).toBe("true");
    expect(byTestId(view.host, "panel").getAttribute("aria-busy")).toBe("true");
    expect(navigate.mock.calls.map(([href]) => href)).toEqual([new URL("/app/b", window.location.href).href]);
  });

  it("嵌套的两个守卫:内层「离开」、外层「留下」→ 页签不先画过去、不跳转", async () => {
    const outerNavigate = vi.fn();
    const innerNavigate = vi.fn();
    function OuterDraft() {
      useUnsavedChanges(true);
      return null;
    }
    view = await mount(
      <UnsavedChangesProvider testId="outer" historyGuard={false} navigate={outerNavigate}>
        <OuterDraft />
        <UnsavedChangesProvider testId="inner" historyGuard={false} navigate={innerNavigate}>
          <DirtyStrip />
        </UnsavedChangesProvider>
      </UnsavedChangesProvider>,
    );
    await realClick(byTestId(view.host, "tab-b"));
    await click(buttonOf("inner-leave"));
    expect(selectedOf("tab-a")).toBe("true");
    await click(buttonOf("outer-stay"));
    expect(selectedOf("tab-a")).toBe("true");
    expect(byTestId(view.host, "panel").hasAttribute("aria-busy")).toBe(false);
    expect(outerNavigate).not.toHaveBeenCalled();
    expect(innerNavigate).not.toHaveBeenCalled();
  });
});

describe("同一个事件对象被再次派发", () => {
  it("在另一个链接页签上重放已被截下的点击:不借上一次的结果,「离开」只选中真正确认的那一个", async () => {
    const navigate = vi.fn();
    view = await mount(
      <UnsavedChangesProvider testId="leave" historyGuard={false} navigate={navigate}>
        <DirtyStrip />
      </UnsavedChangesProvider>,
    );
    const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    await act(async () => {
      byTestId(view!.host, "tab-b").dispatchEvent(event);
    });
    await act(async () => {
      byTestId(view!.host, "tab-c").dispatchEvent(event);
    });
    await click(buttonOf("leave-leave"));
    expect(selectedOf("tab-b")).toBe("true");
    expect(selectedOf("tab-c")).toBe("false");
    expect(navigate.mock.calls.map(([href]) => href)).toEqual([new URL("/app/b", window.location.href).href]);
  });
});

describe("与这次选择无关的在途询问不被借用", () => {
  it("键盘切换(按钮页签):别处的询问还没结算,照样立即先行选中", async () => {
    view = await mount(
      <UnsavedChangesProvider testId="leave" historyGuard={false} linkGuard={false}>
        <Gate />
        <DirtyStrip tabs={TABS} />
      </UnsavedChangesProvider>,
    );
    let pending: Promise<boolean> | null = null;
    act(() => {
      pending = confirmLeave();
    });
    const first = document.getElementById(tabTriggerId("lg", "a"))!;
    await act(async () => {
      first.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(selectedOf("tab-b")).toBe("true");
    await click(buttonOf("leave-stay"));
    await act(async () => {
      await pending;
    });
    expect(selectedOf("tab-b")).toBe("true");
  });

  it("Ctrl / Shift 点击链接页签(新开标签页):别处的询问「离开」后也不在本页先画成选中", async () => {
    view = await mount(
      <UnsavedChangesProvider testId="leave" historyGuard={false} navigate={() => undefined}>
        <Gate />
        <DirtyStrip />
      </UnsavedChangesProvider>,
    );
    act(() => {
      void confirmLeave();
    });
    await realClick(byTestId(view.host, "tab-b"), { ctrlKey: true });
    await realClick(byTestId(view.host, "tab-c"), { shiftKey: true });
    await click(buttonOf("leave-leave"));
    expect(selectedOf("tab-a")).toBe("true");
    expect(byTestId(view.host, "panel").hasAttribute("aria-busy")).toBe(false);
  });
});

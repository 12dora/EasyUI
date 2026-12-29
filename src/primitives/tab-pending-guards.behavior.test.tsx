// @vitest-environment happy-dom
/**
 * 用户风险:页签切换被宿主拒绝(未保存守卫「留下」、回调返回 false)后仍停在点过的页签上;
 * 待定期间选中页签的 aria-controls 指向不存在或隐藏的面板、页面出现重复 id;
 * 选中页签从「+N」回来时指示条原地重新落位;「+N」里的链接被 Ctrl 点击(新开标签页)却在本页先行选中;
 * 分段切换先行选中被撤销后方向键原地打转。
 */
import { act, useLayoutEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { EasyRouterProvider } from "../router/router";
import { NAV_PROGRESS_DELAY_MS } from "../shell/NavigationProgress";
import { NAV_INTENT_TIMEOUT_MS } from "../shell/nav-intent";
import { MenuButton } from "./action-menu-buttons";
import type { ActionMenuItem } from "./action-menu-item";
import { SegmentedToggle } from "./segmented-toggle";
import { TabOverflowMenuButton } from "./tab-overflow-menu";
import { advance, flushFrames, installTabPendingHarness, LaggingTabs, settleMenu, TABS } from "./tab-pending.test-harness";
import { TabSwitch, TabSwitchPanel } from "./tab-switch";
import { TabList, TabPanel, tabPanelId, tabTriggerId, type TabDefinition } from "./tabs";
import { UnsavedChangesProvider, useLeaveConfirmation, useUnsavedChanges } from "./unsaved-changes";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

installTabPendingHarness();

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const selectedOf = (testId: string) => byTestId(view!.host, testId).getAttribute("aria-selected");

describe("宿主拒绝选择", () => {
  it("onSelect 返回 false:不先画成选中,面板不进入加载态", async () => {
    view = await mount(<LaggingTabs active="a" onSelect={() => false} />);
    await click(byTestId(view.host, "tab-b"));
    expect(selectedOf("tab-a")).toBe("true");
    expect(byTestId(view.host, "panel").hasAttribute("aria-busy")).toBe(false);
  });

  it("异步 onSelect resolve false:先行选中随即撤销", async () => {
    let settle: (value: boolean) => void = () => undefined;
    const pendingResult = new Promise<boolean>((resolve) => {
      settle = resolve;
    });
    view = await mount(<LaggingTabs active="a" onSelect={() => pendingResult} />);
    await click(byTestId(view.host, "tab-b"));
    expect(selectedOf("tab-b")).toBe("true");
    await act(async () => settle(false));
    expect(selectedOf("tab-a")).toBe("true");
  });

  /** 两次激活同一页签,各自一个可控的异步结果。 */
  function deferredResults() {
    const settles: Array<(value: boolean) => void> = [];
    const next = () =>
      new Promise<boolean>((resolve) => {
        settles.push(resolve);
      });
    return { next, settle: (index: number, value: boolean) => act(async () => settles[index]?.(value)) };
  }

  it("同一页签激活两次:较早那次 resolve false 不撤销较新的一次;较新的那次 resolve false 才撤销", async () => {
    const results = deferredResults();
    view = await mount(<LaggingTabs active="a" onSelect={results.next} />);
    await click(byTestId(view.host, "tab-b"));
    await click(byTestId(view.host, "tab-b"));
    await results.settle(0, false);
    expect(selectedOf("tab-b")).toBe("true");
    await results.settle(1, false);
    expect(selectedOf("tab-a")).toBe("true");
  });

  it("另一种结算顺序:较新的那次先 resolve false 即撤销,较早那次随后 resolve true 不再选中", async () => {
    const results = deferredResults();
    view = await mount(<LaggingTabs active="a" onSelect={results.next} />);
    await click(byTestId(view.host, "tab-b"));
    await click(byTestId(view.host, "tab-b"));
    await results.settle(1, false);
    expect(selectedOf("tab-a")).toBe("true");
    await results.settle(0, true);
    expect(selectedOf("tab-a")).toBe("true");
  });

  it("回调返回值类型不受限:返回数字等其它值照常先行选中", async () => {
    const seen: string[] = [];
    view = await mount(<LaggingTabs active="a" onSelect={(key) => seen.push(key)} />);
    await click(byTestId(view.host, "tab-b"));
    expect(seen).toEqual(["b"]);
    expect(selectedOf("tab-b")).toBe("true");
  });
});

describe("未保存守卫(confirmLeave)", () => {
  function GuardedTabs() {
    useUnsavedChanges(true);
    const { confirmLeave } = useLeaveConfirmation();
    // 宿主惯用法:先问,「离开」后才发起(异步)切换;这里宿主一直不提交,看条与面板。
    return <LaggingTabs active="a" onSelect={() => void confirmLeave()} />;
  }

  const buttonOf = (testId: string) => byTestId(document.body, testId);

  it("「留下」:页签与面板都不变;「离开」:随即先行选中并进入加载态", async () => {
    vi.useRealTimers();
    installReducedMotion(true);
    view = await mount(
      <UnsavedChangesProvider testId="leave" historyGuard={false} linkGuard={false}>
        <GuardedTabs />
      </UnsavedChangesProvider>,
    );
    await click(byTestId(view.host, "tab-b"));
    expect(selectedOf("tab-a")).toBe("true");
    await click(buttonOf("leave-stay"));
    expect(selectedOf("tab-a")).toBe("true");
    expect(selectedOf("tab-b")).toBe("false");
    expect(byTestId(view.host, "panel").hasAttribute("aria-busy")).toBe(false);

    await click(byTestId(view.host, "tab-b"));
    await click(buttonOf("leave-leave"));
    expect(selectedOf("tab-b")).toBe("true");
    expect(byTestId(view.host, "panel").getAttribute("aria-busy")).toBe("true");
  });

  it("「离开」后宿主自己的切换失败(回调 resolve false):先行选中随即撤销", async () => {
    vi.useRealTimers();
    installReducedMotion(true);
    let fail: () => void = () => undefined;
    function SavingTabs() {
      useUnsavedChanges(true);
      const { confirmLeave } = useLeaveConfirmation();
      const save = () =>
        new Promise<boolean>((resolve) => {
          fail = () => resolve(false);
        });
      return <LaggingTabs active="a" onSelect={() => confirmLeave().then((leave) => (leave ? save() : false))} />;
    }
    view = await mount(
      <UnsavedChangesProvider testId="leave" historyGuard={false} linkGuard={false}>
        <SavingTabs />
      </UnsavedChangesProvider>,
    );
    await click(byTestId(view.host, "tab-b"));
    await click(buttonOf("leave-leave"));
    expect(selectedOf("tab-b")).toBe("true");
    await act(async () => fail());
    expect(selectedOf("tab-a")).toBe("true");
    expect(byTestId(view.host, "panel").hasAttribute("aria-busy")).toBe(false);
  });
});

describe("待定面板的 ARIA 指向", () => {
  it("TabPanel:待定期间面板改用所选页签的 id / aria-labelledby,选中页签的 aria-controls 指向它", async () => {
    view = await mount(<LaggingTabs active="a" />);
    const panel = byTestId(view.host, "panel");
    expect(panel.id).toBe(tabPanelId("lag", "a"));
    await click(byTestId(view.host, "tab-b"));
    expect(panel.id).toBe(tabPanelId("lag", "b"));
    expect(panel.getAttribute("aria-labelledby")).toBe(tabTriggerId("lag", "b"));
    expect(byTestId(view.host, "tab-b").getAttribute("aria-controls")).toBe(panel.id);
    await view.rerender(<LaggingTabs active="c" />);
    expect(panel.id).toBe(tabPanelId("lag", "c"));
    expect(panel.hasAttribute("aria-busy")).toBe(false);
  });

  it("TabPanel:保留的旧内容可见但 inert(控件不可聚焦 / 操作),面板本身仍可聚焦;宿主提交后恢复", async () => {
    const onEdit = vi.fn();
    function Editable({ active }: { active: string }) {
      return (
        <>
          <TabList idBase="ed" aria-label="视图" tabs={TABS} activeKey={active} onSelect={() => undefined} />
          <TabPanel idBase="ed" activeKey={active} testId="ed-panel">
            <button type="button" data-test-id="edit" onClick={onEdit}>
              编辑 {active}
            </button>
          </TabPanel>
        </>
      );
    }
    view = await mount(<Editable active="a" />);
    const edit = byTestId(view.host, "edit");
    edit.focus();
    await click(byTestId(view.host, "tab-b"));
    const panel = byTestId(view.host, "ed-panel");
    expect(panel.id).toBe(tabPanelId("ed", "b"));
    expect(edit.textContent).toContain("编辑 a");
    expect(edit.closest("[inert]")).not.toBeNull();
    expect(panel.hasAttribute("inert")).toBe(false);
    expect(panel.tabIndex).toBe(0);
    await view.rerender(<Editable active="b" />);
    expect(edit.closest("[inert]")).toBeNull();
    await click(edit);
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it("TabSwitch:当前面板代表所选页签;所选页签的常驻面板暂不带 id,页面上没有重复 id", async () => {
    function Switch({ active }: { active: string }) {
      return (
        <>
          <TabList idBase="sw" aria-label="视图" tabs={TABS} activeKey={active} onSelect={() => undefined} testId="sw" />
          <TabSwitch idBase="sw" activeKey={active} order={["a", "b", "c"]} motion="none">
            <TabSwitchPanel tab="a" testId="pa">
              <button type="button" data-test-id="pa-action">A</button>
            </TabSwitchPanel>
            <TabSwitchPanel tab="b" testId="pb">
              <button type="button" data-test-id="pb-action">B</button>
            </TabSwitchPanel>
          </TabSwitch>
        </>
      );
    }
    view = await mount(<Switch active="b" />);
    await view.rerender(<Switch active="a" />);
    await click(byTestId(view.host, "tab-b"));
    const visible = byTestId(view.host, "pa");
    expect(visible.id).toBe(tabPanelId("sw", "b"));
    expect(visible.getAttribute("aria-labelledby")).toBe(tabTriggerId("sw", "b"));
    expect(visible.getAttribute("aria-busy")).toBe("true");
    expect(byTestId(view.host, "pa-action").closest("[inert]")).not.toBeNull();
    expect(byTestId(view.host, "pb").hasAttribute("id")).toBe(false);
    expect(document.querySelectorAll(`[id='${tabPanelId("sw", "b")}']`)).toHaveLength(1);
    await view.rerender(<Switch active="b" />);
    expect(byTestId(view.host, "pb").id).toBe(tabPanelId("sw", "b"));
    expect(byTestId(view.host, "pa").id).toBe(tabPanelId("sw", "a"));
    expect(byTestId(view.host, "pb-action").closest("[inert]")).toBeNull();
  });

  it("宿主提交到第三个页签的那一次提交(撤销登记的副作用之前):不带上一个待定项的加载态", async () => {
    const commits: Array<{ busy: boolean; bar: boolean }> = [];
    /** 布局副作用在 DOM 写入之后、被动副作用(撤销登记)之前执行:记下 C 第一次提交时面板的样子。 */
    function CommitProbe({ active }: { active: string }) {
      useLayoutEffect(() => {
        const panel = document.querySelector("[data-test-id='probe-panel']");
        if (active !== "c" || !panel || commits.length > 0) return;
        commits.push({ busy: panel.hasAttribute("aria-busy"), bar: panel.querySelector("[data-part='tab-pending-bar']") !== null });
      });
      return null;
    }
    function Probed({ active }: { active: string }) {
      return (
        <>
          <TabList idBase="pr" aria-label="视图" tabs={TABS} activeKey={active} onSelect={() => undefined} />
          <TabPanel idBase="pr" activeKey={active} testId="probe-panel">
            <CommitProbe active={active} />
            <p>内容 {active}</p>
          </TabPanel>
        </>
      );
    }
    view = await mount(<Probed active="a" />);
    await click(byTestId(view.host, "tab-b"));
    await advance(NAV_PROGRESS_DELAY_MS);
    expect(view.host.querySelector("[data-part='tab-pending-bar']")).not.toBeNull();
    await view.rerender(<Probed active="c" />);
    expect(commits).toEqual([{ busy: false, bar: false }]);
  });
});

describe("待定期间子组件自己挂上的控件", () => {
  it("只由子组件状态更新新挂上的直接子元素同样 inert;宿主提交后恢复", async () => {
    let reveal: () => void = () => undefined;
    function LateControl() {
      const [shown, setShown] = useState(false);
      reveal = () => setShown(true);
      return shown ? (
        <button type="button" data-test-id="late">
          稍后出现
        </button>
      ) : (
        <span data-test-id="early">占位</span>
      );
    }
    function Late({ active }: { active: string }) {
      return (
        <>
          <TabList idBase="late" aria-label="视图" tabs={TABS} activeKey={active} onSelect={() => undefined} />
          <TabPanel idBase="late" activeKey={active} testId="late-panel">
            <LateControl />
          </TabPanel>
        </>
      );
    }
    view = await mount(<Late active="a" />);
    await click(byTestId(view.host, "tab-b"));
    expect(byTestId(view.host, "early").closest("[inert]")).not.toBeNull();
    // 只有 LateControl 重渲染(面板与条不渲染):新的直接子元素也要 inert。
    await act(async () => reveal());
    const late = byTestId(view.host, "late");
    expect(late.closest("[inert]")).not.toBeNull();
    expect(byTestId(view.host, "late-panel").hasAttribute("inert")).toBe(false);
    await view.rerender(<Late active="b" />);
    expect(late.closest("[inert]")).toBeNull();
  });
});

describe("回调兼容", () => {
  it("SegmentedToggle:返回数字的 onChange 照常可用并先行选中", async () => {
    const seen: string[] = [];
    const OPTIONS = [
      { value: "x", label: "甲" },
      { value: "y", label: "乙" },
    ] as const;
    view = await mount(<SegmentedToggle<"x" | "y"> aria-label="视图" value="x" options={OPTIONS} onChange={(value) => seen.push(value)} />);
    const [, second] = Array.from(view.host.querySelectorAll("button"));
    await click(second!);
    expect(seen).toEqual(["y"]);
    expect(second!.getAttribute("aria-pressed")).toBe("true");
  });

  it("ActionMenuItem.onSelect 仍是无参回调:带可选业务参数的处理函数可直接用,命令项被调用时不收到任何参数", async () => {
    vi.useRealTimers();
    const calls: unknown[][] = [];
    const run = (...args: [mode?: string]) => {
      calls.push(args);
    };
    const items: ActionMenuItem[] = [{ key: "run", label: "运行", onSelect: run }];
    view = await mount(
      <MenuButton items={items} testId="cmd">
        更多
      </MenuButton>,
    );
    await click(byTestId(view.host, "cmd"));
    await settleMenu();
    await click(byTestId(document.body, "cmd-item-run"));
    expect(calls).toEqual([[]]);
  });
});

describe("指示条:从「+N」菜单选中的页签回到条上", () => {
  const FIVE: readonly TabDefinition[] = ["a", "b", "c", "d", "e"].map((key) => ({ key, label: `Tab ${key}`, testId: `tab-${key}` }));

  function MenuStrip() {
    const [active, setActive] = useState("a");
    return <TabList idBase="ov" aria-label="分区" tabs={FIVE} activeKey={active} onSelect={setActive} overflow="menu" testId="strip" />;
  }

  it("经真实的「+N」菜单选中:指示条保留过渡、从原位滑到回到条上的页签(不重新落位)", async () => {
    vi.useRealTimers();
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
    // 外框宽 250:页签各 80,只放得下 a 与 b,其余进「+N」。
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get(this: HTMLElement) {
        return this.getAttribute("data-part") === "tab-list-frame" ? 250 : 0;
      },
    });
    try {
      view = await mount(<MenuStrip />);
      await act(async () => {
        await import("./tab-overflow-menu");
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      await flushFrames();
      const indicator = () => byTestId(view!.host, "strip-indicator");
      expect(indicator().className).toContain("transition-");
      await click(byTestId(view.host, "strip-more"));
      await settleMenu();
      await click(byTestId(document.body, "strip-more-item-d"));
      expect(selectedOf("tab-d")).toBe("true");
      expect(indicator().style.transform).toBe("translateX(80px) scaleX(80)");
      expect(indicator().className).toContain("transition-");
    } finally {
      if (original) Object.defineProperty(HTMLElement.prototype, "clientWidth", original);
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth;
    }
  });
});

describe("「+N」菜单里的链接页签", () => {
  const navigate = vi.fn();
  const stopNative = (event: Event) => event.preventDefault();
  beforeEach(() => document.addEventListener("click", stopNative));
  afterEach(() => document.removeEventListener("click", stopNative));

  it("普通点击先行选中;Ctrl 点击只回调、不先画成选中", async () => {
    vi.useRealTimers();
    const onSelect = vi.fn();
    const tabs: readonly TabDefinition[] = [{ key: "b", label: "外贸", href: "/app/b" }];
    view = await mount(
      <EasyRouterProvider router={{ navigate }}>
        <TabOverflowMenuButton tabs={tabs} onSelect={onSelect} intentFor={() => undefined} name="更多" short="+1" failedName="更多" retryFocus={{ current: false }} testId="more" />
      </EasyRouterProvider>,
    );
    const open = async () => {
      await click(byTestId(view!.host, "more"));
      await settleMenu();
      return byTestId(document.body, "more-item-b");
    };
    const ctrl = await open();
    await act(async () => {
      ctrl.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ctrlKey: true }));
    });
    expect(onSelect).toHaveBeenLastCalledWith("b", false);
    const plain = await open();
    await act(async () => {
      plain.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
    });
    expect(onSelect).toHaveBeenLastCalledWith("b", true);
  });
});

describe("SegmentedToggle 方向键从焦点所在项出发", () => {
  it("先行选中超时撤销后,焦点仍在所选项:下一次方向键从焦点继续前进", async () => {
    const OPTIONS = [
      { value: "a", label: "甲" },
      { value: "b", label: "乙" },
      { value: "c", label: "丙" },
    ] as const;
    const onChange = vi.fn();
    view = await mount(<SegmentedToggle<"a" | "b" | "c"> idBase="kb" aria-label="视图" value="a" options={OPTIONS} onChange={onChange} />);
    const option = (value: string) => document.getElementById(tabTriggerId("kb", value))!;
    option("a").focus();
    await act(async () => {
      option("a").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(document.activeElement).toBe(option("b"));
    await advance(NAV_INTENT_TIMEOUT_MS);
    expect(option("a").getAttribute("aria-selected")).toBe("true");
    await act(async () => {
      option("b").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(onChange).toHaveBeenLastCalledWith("c");
    expect(document.activeElement).toBe(option("c"));
  });
});

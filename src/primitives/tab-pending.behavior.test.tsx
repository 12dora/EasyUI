// @vitest-environment happy-dom
/**
 * 用户风险:宿主的选中值要等异步提交(地址栏查询串导航)才变,点页签后旧页签、旧下划线一直停着,
 * 新内容到了才一起跳过去 —— 看起来像没点上;被宿主拒绝的选择又不能永远停在错误的页签上;
 * 等待期间面板没有任何加载提示,秒切时却又不该闪一下进度条。
 */
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { EasyRouterProvider } from "../router/router";
import { NAV_PROGRESS_DELAY_MS } from "../shell/NavigationProgress";
import { NAV_INTENT_TIMEOUT_MS } from "../shell/nav-intent";
import { SegmentedToggle } from "./segmented-toggle";
import { advance, flushFrames, installTabPendingHarness, LaggingTabs } from "./tab-pending.test-harness";
import { TabSwitch, TabSwitchPanel } from "./tab-switch";
import { TabList, TabPanel, type TabDefinition } from "./tabs";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

installTabPendingHarness();

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const selectedOf = (testId: string) => byTestId(view!.host, testId).getAttribute("aria-selected");

describe("TabList 乐观选中", () => {
  it("点击当帧画成选中(aria-selected、roving tabindex、指示条滑过去),宿主随后追上不再变化", async () => {
    const onSelect = vi.fn();
    view = await mount(<LaggingTabs active="a" onSelect={onSelect} />);
    await flushFrames();
    const indicator = byTestId(view.host, "strip-indicator");
    expect(indicator.style.transform).toContain("translateX(0px)");
    await click(byTestId(view.host, "tab-b"));
    expect(onSelect).toHaveBeenCalledWith("b");
    expect(selectedOf("tab-b")).toBe("true");
    expect(selectedOf("tab-a")).toBe("false");
    expect(byTestId(view.host, "tab-b").tabIndex).toBe(0);
    expect(byTestId(view.host, "tab-a").tabIndex).toBe(-1);
    // 同一个已落位的实例里滑动:过渡类保留,位置换到第二个页签。
    expect(indicator.style.transform).toContain("translateX(80px)");
    expect(indicator.className).toContain("transition-");
    await view.rerender(<LaggingTabs active="b" onSelect={onSelect} />);
    expect(selectedOf("tab-b")).toBe("true");
    expect(byTestId(view.host, "strip-indicator")).toBe(indicator);
  });

  it("宿主一直不接受:超时后弹回宿主的 activeKey", async () => {
    view = await mount(<LaggingTabs active="a" />);
    await click(byTestId(view.host, "tab-b"));
    expect(selectedOf("tab-b")).toBe("true");
    await advance(NAV_INTENT_TIMEOUT_MS - 1);
    expect(selectedOf("tab-b")).toBe("true");
    await advance(1);
    expect(selectedOf("tab-a")).toBe("true");
    expect(selectedOf("tab-b")).toBe("false");
  });

  it("宿主的 activeKey 变成别的页签:以宿主为准,待定项作废", async () => {
    view = await mount(<LaggingTabs active="a" />);
    await click(byTestId(view.host, "tab-b"));
    await view.rerender(<LaggingTabs active="c" />);
    expect(selectedOf("tab-c")).toBe("true");
    expect(selectedOf("tab-b")).toBe("false");
  });

  it("宿主同步改 state:与原来一样,没有待定态", async () => {
    function Local() {
      const [active, setActive] = useState("a");
      return <LaggingTabs active={active} onSelect={setActive} />;
    }
    view = await mount(<Local />);
    await click(byTestId(view.host, "tab-c"));
    expect(selectedOf("tab-c")).toBe("true");
    expect(byTestId(view.host, "panel").hasAttribute("aria-busy")).toBe(false);
  });

  it("方向键选中同样当帧画上", async () => {
    view = await mount(<LaggingTabs active="a" />);
    const first = byTestId(view.host, "tab-a");
    first.focus();
    await act(async () => {
      first.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(selectedOf("tab-b")).toBe("true");
    expect(document.activeElement).toBe(byTestId(view.host, "tab-b"));
  });
});

describe("链接页签的乐观选中", () => {
  const LINKS: readonly TabDefinition[] = [
    { key: "a", label: "全部", href: "/app/a", testId: "link-a" },
    { key: "b", label: "我的", href: "/app/b", testId: "link-b" },
  ];
  const navigate = vi.fn();
  // 浏览器自己处理的点击(新标签页)不要真的在 happy-dom 里跳转。
  const stopNative = (event: Event) => event.preventDefault();

  beforeEach(() => {
    navigate.mockClear();
    document.addEventListener("click", stopNative);
  });
  afterEach(() => document.removeEventListener("click", stopNative));

  function Links() {
    return (
      <EasyRouterProvider router={{ navigate }}>
        <TabList idBase="links" aria-label="范围" tabs={LINKS} activeKey="a" onSelect={() => undefined} />
      </EasyRouterProvider>
    );
  }

  it("普通点击先画成选中;Ctrl / ⌘ 点击(新开标签页)不改当前条", async () => {
    view = await mount(<Links />);
    await act(async () => {
      byTestId(view!.host, "link-b").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ctrlKey: true }));
    });
    expect(selectedOf("link-b")).toBe("false");
    expect(navigate).not.toHaveBeenCalled();
    await act(async () => {
      byTestId(view!.host, "link-b").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
    });
    expect(navigate).toHaveBeenCalledWith("/app/b", expect.anything());
    expect(selectedOf("link-b")).toBe("true");
  });
});

describe("待定面板", () => {
  it("TabPanel:立即 aria-busy;延迟后才显出进度条并调暗;宿主追上后撤掉", async () => {
    view = await mount(<LaggingTabs active="a" />);
    const panel = byTestId(view.host, "panel");
    await click(byTestId(view.host, "tab-b"));
    expect(panel.getAttribute("aria-busy")).toBe("true");
    expect(panel.querySelector("[data-part='tab-pending-bar']")).toBeNull();
    await advance(NAV_PROGRESS_DELAY_MS - 1);
    expect(panel.querySelector("[data-part='tab-pending-bar']")).toBeNull();
    await advance(1);
    expect(byTestId(view.host, "panel-pending").getAttribute("aria-hidden")).toBe("true");
    expect(panel.getAttribute("data-pending")).toBe("true");
    expect(panel.className).toContain("relative");
    await view.rerender(<LaggingTabs active="b" />);
    expect(panel.hasAttribute("aria-busy")).toBe(false);
    expect(panel.hasAttribute("data-pending")).toBe(false);
    expect(panel.querySelector("[data-part='tab-pending-bar']")).toBeNull();
  });

  it("秒切(延迟内宿主就追上):始终不出进度条", async () => {
    view = await mount(<LaggingTabs active="a" />);
    await click(byTestId(view.host, "tab-b"));
    await advance(NAV_PROGRESS_DELAY_MS / 2);
    await view.rerender(<LaggingTabs active="b" />);
    await advance(NAV_PROGRESS_DELAY_MS * 2);
    expect(view.host.querySelector("[data-part='tab-pending-bar']")).toBeNull();
  });

  it("不同 idBase 的面板不受影响", async () => {
    view = await mount(
      <>
        <LaggingTabs active="a" />
        <TabPanel idBase="other" activeKey="a" testId="other">
          <p>别处</p>
        </TabPanel>
      </>,
    );
    await click(byTestId(view.host, "tab-b"));
    expect(byTestId(view.host, "other").hasAttribute("aria-busy")).toBe(false);
  });

  it("SegmentedToggle(idBase)+ TabSwitch:分段先选中,当前面板加载中", async () => {
    const OPTIONS = [
      { value: "day", label: "日" },
      { value: "week", label: "周" },
    ] as const;
    function Lagging({ value }: { value: "day" | "week" }) {
      return (
        <>
          <SegmentedToggle idBase="seg" aria-label="周期" value={value} options={OPTIONS} onChange={() => undefined} testId="seg" />
          <TabSwitch idBase="seg" activeKey={value} order={["day", "week"]} motion="none">
            <TabSwitchPanel tab="day" testId="day">日报</TabSwitchPanel>
            <TabSwitchPanel tab="week" testId="week">周报</TabSwitchPanel>
          </TabSwitch>
        </>
      );
    }
    view = await mount(<Lagging value="day" />);
    const week = Array.from(view.host.querySelectorAll("button")).find((button) => button.textContent === "周")!;
    await click(week);
    expect(week.getAttribute("aria-selected")).toBe("true");
    const day = byTestId(view.host, "day");
    expect(day.getAttribute("aria-busy")).toBe("true");
    await advance(NAV_PROGRESS_DELAY_MS);
    expect(byTestId(view.host, "day-pending")).toBeTruthy();
    await view.rerender(<Lagging value="week" />);
    expect(byTestId(view.host, "week").hasAttribute("aria-busy")).toBe(false);
    expect(view.host.querySelector("[data-part='tab-pending-bar']")).toBeNull();
  });
});

describe("SegmentedToggle 乐观选中", () => {
  const OPTIONS = [
    { value: "cny", label: "人民币" },
    { value: "orig", label: "原币" },
  ] as const;

  it("group 模式:点击当帧 aria-pressed 换过去;宿主不接受则超时弹回", async () => {
    const onChange = vi.fn();
    view = await mount(<SegmentedToggle<"cny" | "orig"> aria-label="币种" value="cny" options={OPTIONS} onChange={onChange} />);
    const [cny, orig] = Array.from(view.host.querySelectorAll("button"));
    await click(orig!);
    expect(onChange).toHaveBeenCalledWith("orig");
    expect(orig!.getAttribute("aria-pressed")).toBe("true");
    expect(cny!.getAttribute("aria-pressed")).toBe("false");
    await advance(NAV_INTENT_TIMEOUT_MS);
    expect(cny!.getAttribute("aria-pressed")).toBe("true");
  });
});

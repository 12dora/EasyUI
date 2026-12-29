// @vitest-environment happy-dom
/**
 * 用户风险:页签条当尾槽后,尾槽申请出现 / 消失不能让页签条重挂(焦点与指示条丢失);兜底槽不先于 TabList 抢槽;
 * 隐藏面板里的 FilterBar 不叠进页签行;带 trailing 的页签条类名契约。
 */
import { useEffect, type ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { FilterBar } from "./filter-bar";
import { TabSwitch, TabSwitchPanel } from "./tab-switch";
import { TabList } from "./tabs";
import { TrailingSlot, TrailingSlotScope } from "./trailing-slot";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const TABS = [
  { key: "a", label: "全部" },
  { key: "b", label: "内贸" },
];
const SECTION_TABS = [
  { key: "overview", label: "概览" },
  { key: "detail", label: "明细" },
];
const toggle = <button type="button" data-test-id="promoted">人民币 / 原币</button>;

function Tabs({ testId = "tabs", trailing }: { testId?: string; trailing?: ReactNode }) {
  return <TabList idBase={testId} aria-label="视图" tabs={TABS} activeKey="a" onSelect={() => undefined} inset testId={testId} trailing={trailing} />;
}

describe("TabList trailing / 当槽", () => {
  it("trailing:渲染在页签条同行最右端(data-part='tab-list-trailing'),窄宽可换行", async () => {
    view = await mount(
      <TabList
        idBase="t"
        aria-label="Sections"
        tabs={SECTION_TABS}
        activeKey="overview"
        onSelect={() => {}}
        trailing={<button type="button" data-test-id="strip-trailing">筛选</button>}
        testId="strip"
      />,
    );
    const frame = view.host.querySelector<HTMLElement>("[data-part='tab-list-frame']");
    const trailing = view.host.querySelector<HTMLElement>("[data-part='tab-list-trailing']");
    expect(frame).not.toBeNull();
    // 外框可换行、不带底线;底线画在页签条自己身上(换行后仍紧贴选中指示条),条撑满同行剩余宽度,trailing 同行时补一段同样的底线。
    expect(frame?.className.split(/\s+/)).toEqual(expect.arrayContaining(["flex", "flex-wrap", "items-end"]));
    expect(frame?.className.split(/\s+/)).not.toContain("border-b");
    // 间距由 trailing 自己的 ps-3 承担(带底线),外框不留列间距 —— 底线在条与 trailing 之间不断开。
    expect(frame?.className.split(/\s+/)).toContain("gap-x-0");
    const list = byTestId(view.host, "strip");
    expect(list.className.split(/\s+/)).toEqual(expect.arrayContaining(["border-b", "border-hairline", "flex-auto", "min-w-0"]));
    expect(trailing?.className.split(/\s+/)).toEqual(expect.arrayContaining(["self-stretch", "ps-3", "border-b", "border-hairline"]));
    expect(trailing).not.toBeNull();
    expect(trailing?.className.split(/\s+/)).toEqual(expect.arrayContaining(["ml-auto", "items-center", "gap-2"]));
    expect(trailing?.contains(byTestId(view.host, "strip-trailing"))).toBe(true);
  });

  it("申请出现 / 消失时页签条不重挂:同一批 DOM 节点,聚焦的页签保持焦点(键盘不丢位置)", async () => {
    const node = (withBar: boolean) => (
      <TrailingSlotScope enabled>
        <Tabs />
        {withBar ? <FilterBar trailing={toggle} /> : null}
      </TrailingSlotScope>
    );
    view = await mount(node(false));
    const list = byTestId(view.host, "tabs");
    const second = view.host.querySelectorAll<HTMLElement>('[role="tab"]')[1];
    const indicator = byTestId(view.host, "tabs-indicator");
    second.focus();
    expect(document.activeElement).toBe(second);
    await view.rerender(node(true));
    expect(byTestId(view.host, "tabs")).toBe(list);
    expect(view.host.querySelectorAll('[role="tab"]')[1]).toBe(second);
    expect(byTestId(view.host, "tabs-indicator")).toBe(indicator);
    expect(document.activeElement).toBe(second);
    expect(view.host.querySelector("[data-part='tab-list-trailing']")?.contains(byTestId(view.host, "promoted"))).toBe(true);
    await view.rerender(node(false));
    expect(byTestId(view.host, "tabs")).toBe(list);
    expect(document.activeElement).toBe(second);
    expect(view.host.querySelector("[data-part='tab-list-trailing']")).toBeNull();
  });

  it("有 TabList 候选时不先渲染兜底槽:promoted 内容只挂载一次", async () => {
    let mounts = 0;
    function Counted() {
      useEffect(() => {
        mounts += 1;
      }, []);
      return <button type="button" data-test-id="promoted">原币</button>;
    }
    view = await mount(
      <TrailingSlotScope enabled>
        <Tabs />
        <FilterBar trailing={<Counted />} />
        <TrailingSlot />
      </TrailingSlotScope>,
    );
    expect(mounts).toBe(1);
    expect(view.host.querySelector("[data-part='trailing-slot']")).toBeNull();
    expect(view.host.querySelector("[data-part='tab-list-trailing']")?.contains(byTestId(view.host, "promoted"))).toBe(true);
  });

  it("TabSwitchPanel 的隐藏面板(keepMounted)里的 FilterBar 不上提,激活后才上提", async () => {
    const node = (active: string) => (
      <TrailingSlotScope enabled>
        <Tabs />
        <TabSwitch idBase="sw" activeKey={active} order={["a", "b"]}>
          <TabSwitchPanel tab="a"><FilterBar trailing={<button type="button" data-test-id="from-a">A</button>} testId="fb-a" /></TabSwitchPanel>
          <TabSwitchPanel tab="b"><FilterBar trailing={<button type="button" data-test-id="from-b">B</button>} testId="fb-b" /></TabSwitchPanel>
        </TabSwitch>
      </TrailingSlotScope>
    );
    view = await mount(node("a"));
    await view.rerender(node("b"));
    const slot = view.host.querySelector("[data-part='tab-list-trailing']")!;
    expect(slot.contains(byTestId(view.host, "from-b"))).toBe(true);
    // 隐藏的面板 a 仍挂载,但它的 trailing 留在原位,不叠进页签行。
    expect(slot.contains(byTestId(view.host, "from-a"))).toBe(false);
    expect(byTestId(view.host, "fb-a").contains(byTestId(view.host, "from-a"))).toBe(true);
  });
});

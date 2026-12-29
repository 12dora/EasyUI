// @vitest-environment happy-dom
/**
 * 用户风险:宿主自己的页签卡(Card flush + TabList inset)也要能把只有 trailing 的 FilterBar 并进页签行,
 * 且右内边距只加一次;作用域外 / 边界内 / 兼容多个 TabList 时不乱上提。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Card, CardBody } from "./card";
import { FilterBar } from "./filter-bar";
import { TabList } from "./tabs";
import { TrailingSlot, TrailingSlotBoundary, TrailingSlotConsume, TrailingSlotScope } from "./trailing-slot";
import { CompactLayoutProvider } from "./use-compact-layout";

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
const PAD = "px-[var(--ui-card-pad,16px)]";
const toggle = <button type="button" data-test-id="promoted">人民币 / 原币</button>;

function Tabs({ testId = "tabs", trailing }: { testId?: string; trailing?: ReactNode }) {
  return <TabList idBase={testId} aria-label="视图" tabs={TABS} activeKey="a" onSelect={() => undefined} inset testId={testId} trailing={trailing} />;
}

describe("TabList 当尾槽(宿主页签卡)", () => {
  it("Card flush + TabList inset + 只有 trailing 的 FilterBar:进 tab-list-trailing,右内边距只在外框上加一次", async () => {
    view = await mount(
      <CompactLayoutProvider compact={false}>
        <TrailingSlotScope enabled>
          <Card flush>
            <Tabs />
            <CardBody>
              <FilterBar trailing={toggle} testId="fb" />
            </CardBody>
          </Card>
        </TrailingSlotScope>
      </CompactLayoutProvider>,
    );
    const frame = view.host.querySelector<HTMLElement>("[data-part='tab-list-frame']")!;
    const slot = frame.querySelector<HTMLElement>("[data-part='tab-list-trailing']")!;
    expect(slot.contains(byTestId(view.host, "promoted"))).toBe(true);
    expect(view.host.querySelector("[data-part='filter-bar']")).toBeNull();
    expect(view.host.querySelector("[data-part='trailing-slot']")).toBeNull();
    expect(frame.className.split(/\s+/)).toContain(PAD);
    expect(slot.className.split(/\s+/)).not.toContain(PAD);
    expect(slot.className.split(/\s+/)).toContain("empty:hidden");
  });

  it("没有 FilterBar 申请时外框不参与版式;FilterBar 卸载后槽回收(无残留空槽)", async () => {
    const node = (withBar: boolean) => (
      <TrailingSlotScope enabled>
        <Tabs />
        {withBar ? <FilterBar trailing={toggle} /> : null}
      </TrailingSlotScope>
    );
    view = await mount(node(false));
    expect(view.host.querySelector("[data-part='tab-list-frame']")?.className).toBe("contents");
    expect(view.host.querySelector("[data-part='tab-list-trailing']")).toBeNull();
    await view.rerender(node(true));
    expect(view.host.querySelector("[data-part='tab-list-trailing']")?.contains(byTestId(view.host, "promoted"))).toBe(true);
    await view.rerender(node(false));
    expect(view.host.querySelector("[data-part='tab-list-frame']")?.className).toBe("contents");
    expect(view.host.querySelector("[data-part='tab-list-trailing']")).toBeNull();
  });

  it("TabList 自己带 trailing 时不当槽;兜底槽接手", async () => {
    view = await mount(
      <TrailingSlotScope enabled>
        <Tabs trailing={<span data-test-id="own">自带</span>} />
        <FilterBar trailing={toggle} />
        <TrailingSlot />
      </TrailingSlotScope>,
    );
    expect(view.host.querySelector("[data-part='trailing-slot']")?.contains(byTestId(view.host, "promoted"))).toBe(true);
    expect(view.host.querySelectorAll("[data-part='tab-list-trailing']")).toHaveLength(1);
    expect(view.host.querySelector("[data-part='tab-list-trailing']")?.contains(byTestId(view.host, "own"))).toBe(true);
    expect(view.host.querySelector("[data-part='tab-list-trailing']")?.contains(byTestId(view.host, "promoted"))).toBe(false);
  });

  it("同一作用域里有多个 TabList 时只有第一个当槽", async () => {
    view = await mount(
      <TrailingSlotScope enabled>
        <Tabs testId="first" />
        <Tabs testId="second" />
        <FilterBar trailing={toggle} />
      </TrailingSlotScope>,
    );
    const slots = view.host.querySelectorAll("[data-part='tab-list-trailing']");
    expect(slots).toHaveLength(1);
    expect(slots[0].closest("[data-part='tab-list-frame']")?.querySelector('[data-test-id="first"]')).not.toBeNull();
    expect(byTestId(view.host, "second").closest("[data-part='tab-list-frame']")?.className).toBe("contents");
  });

  it("TrailingSlotBoundary 里的 TabList 不当槽、FilterBar 不上提", async () => {
    view = await mount(
      <TrailingSlotScope enabled>
        <TrailingSlotBoundary>
          <Tabs />
          <FilterBar trailing={toggle} testId="fb" />
        </TrailingSlotBoundary>
      </TrailingSlotScope>,
    );
    expect(view.host.querySelector("[data-part='tab-list-frame']")).toBeNull();
    expect(byTestId(view.host, "fb").querySelector('[data-test-id="promoted"]')).toBeTruthy();
  });

  it("consume={false}:只有 TrailingSlotConsume 里的 FilterBar 上提", async () => {
    view = await mount(
      <TrailingSlotScope enabled consume={false}>
        <Tabs />
        <div data-test-id="outside"><FilterBar trailing={<button type="button" data-test-id="outside-toggle">外</button>} /></div>
        <TrailingSlotConsume>
          <FilterBar trailing={toggle} />
        </TrailingSlotConsume>
      </TrailingSlotScope>,
    );
    expect(byTestId(view.host, "outside").contains(byTestId(view.host, "outside-toggle"))).toBe(true);
    expect(view.host.querySelector("[data-part='tab-list-trailing']")?.contains(byTestId(view.host, "promoted"))).toBe(true);
  });
});
